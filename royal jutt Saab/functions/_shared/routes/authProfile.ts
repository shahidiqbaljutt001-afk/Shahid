import {
  buildClearSessionCookie,
  buildSessionCookie,
  createUserSession,
  extractAuthToken,
  hashPassword,
  isFirstRegisteredUserD1,
  isOwnerUser,
  randomToken,
  requireAuth,
  resolveAuthUser,
  sha256Hex,
  verifyPassword,
  type DbUserRow,
} from '../auth.ts';
import { errorResponse, jsonResponse, matchPath, readJsonBody, type PagesEnv } from '../cfTypes.ts';
import {
  awardUserCoins,
  getAppSetting,
  getProgressionSettings,
  getUserById,
  getUserByUsernameOrEmail,
  isDecorationUnlocked,
  listCustomFrames,
  logAdminAction,
  mapPublicUserAsync,
  mapUserProfileAsync,
  normalizeVipTier,
  parseUserDecorationsState,
  setAppSetting,
} from '../dbHelpers.ts';
import {
  ALLOWED_IMAGE_EXTS,
  detectImageExt,
  putR2Buffer,
  readUploadBytes,
  serveR2Response,
} from '../r2.ts';
import {
  DECORATION_CATALOG,
  makeDecorationKey,
  type DecorationCategory,
} from '../../../src/shared/decorations.ts';
import { AVATAR_OPTIONS } from '../../../src/shared/types.ts';

export async function handleAuthAndProfileRoutes(
  request: Request,
  env: PagesEnv,
  pathname: string
): Promise<Response | null> {
  const method = request.method.toUpperCase();

  if (pathname === '/api/health' && method === 'GET') {
    return jsonResponse({
      ok: true,
      runtime: 'cloudflare-pages-d1-r2',
      r2RoomsBound: Boolean(env.ROOMS_BUCKET),
      r2GiftsBound: Boolean(env.GIFTS_BUCKET),
    });
  }

  // Serve R2 objects cleanly: /api/r2/rooms/<key> or /api/r2/gifts/<key>
  if (method === 'GET' && pathname.startsWith('/api/r2/')) {
    const rest = pathname.slice('/api/r2/'.length);
    const slashIdx = rest.indexOf('/');
    if (slashIdx <= 0) return errorResponse('Invalid R2 asset path.', 400);
    const targetRaw = rest.slice(0, slashIdx);
    const key = decodeURIComponent(rest.slice(slashIdx + 1));
    if (targetRaw !== 'rooms' && targetRaw !== 'gifts') {
      return errorResponse('Invalid R2 bucket target.', 400);
    }
    return serveR2Response(env, targetRaw, key);
  }

  if (pathname === '/api/auth/register' && method === 'POST') {
    const body = await readJsonBody<{
      username?: string;
      displayName?: string;
      email?: string;
      password?: string;
      avatarUrl?: string;
      isOver18?: boolean;
    }>(request);
    if (!body.isOver18) {
      return errorResponse('You must confirm you are 18+ years old to create an account.', 400);
    }
    const cleanUser = (body.username || '').trim().replace(/^@+/, '').toLowerCase();
    const cleanEmail = (body.email || '').trim().toLowerCase();
    const cleanDisplay = (body.displayName || cleanUser || 'Royal Guest').trim().slice(0, 32);
    const password = String(body.password || '');

    if (!/^[a-z0-9_]{3,24}$/.test(cleanUser)) {
      return errorResponse('Username must be 3-24 letters, numbers, or underscores.', 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return errorResponse('Please enter a valid email address.', 400);
    }
    if (password.length < 6 || password.length > 128) {
      return errorResponse('Password must be 6-128 characters.', 400);
    }

    const dup = await env.DB.prepare(
      'SELECT id FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?'
    )
      .bind(cleanUser, cleanEmail)
      .first();
    if (dup) {
      return errorResponse('An account with that username or email already exists.', 409);
    }

    const shouldBeSuperAdmin = cleanEmail === 'saabj7791@gmail.com';

    const userId = crypto.randomUUID();
    const pwHash = await hashPassword(password);
    const now = new Date().toISOString();
    const avatarUrl =
      typeof body.avatarUrl === 'string' && body.avatarUrl.trim()
        ? body.avatarUrl.trim()
        : AVATAR_OPTIONS[0].url;

    await env.DB.prepare(
      `INSERT INTO users (id, username, display_name, email, password_hash, avatar_url, bio, role, age_verified_at, coins, xp, wins, gifts_sent_value, gifts_received_value, created_at)
       VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, ?, 0, 0, 0, 0, ?)`
    )
      .bind(
        userId,
        cleanUser,
        cleanDisplay,
        cleanEmail,
        pwHash,
        avatarUrl,
        shouldBeSuperAdmin ? 'super_admin' : 'user',
        now,
        shouldBeSuperAdmin ? 10_000_000 : 1_000_000,
        now
      )
      .run();

    const created = (await getUserById(env, userId))!;
    const { token } = await createUserSession(env, userId);
    const profile = await mapUserProfileAsync(env, created);
    return jsonResponse(
      { user: profile, token },
      201,
      { 'Set-Cookie': buildSessionCookie(request, token) }
    );
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const body = await readJsonBody<{ identifier?: string; password?: string }>(request);
    const identifier = String(body.identifier || '').trim();
    const password = String(body.password || '');
    if (!identifier || !password) {
      return errorResponse('Enter both username/email and password.', 400);
    }

    let user = await getUserByUsernameOrEmail(env, identifier);
    if (!user) {
      return errorResponse(
        'No account found with that email or username. Tap "Register" to create your account.',
        401
      );
    }
    if (user.is_banned) {
      return errorResponse('This account has been suspended.', 403);
    }

    const ok = await verifyPassword(password, user.password_hash);
    if (!ok) {
      return errorResponse('Invalid username/email or password.', 401);
    }

    const isStrictOwner = isOwnerUser(user, env);
    if (isStrictOwner && user.role !== 'super_admin') {
      await env.DB.prepare("UPDATE users SET role = 'super_admin' WHERE id = ?").bind(user.id).run();
      user = (await getUserById(env, user.id))!;
    } else if (!isStrictOwner && user.role === 'super_admin') {
      await env.DB.prepare("UPDATE users SET role = 'user' WHERE id = ?").bind(user.id).run();
      user = (await getUserById(env, user.id))!;
    }

    const { token } = await createUserSession(env, user.id);
    const profile = await mapUserProfileAsync(env, user);
    return jsonResponse(
      { user: profile, token },
      200,
      { 'Set-Cookie': buildSessionCookie(request, token) }
    );
  }

  if (pathname === '/api/auth/me' && method === 'GET') {
    const user = await resolveAuthUser(request, env);
    if (!user) return jsonResponse({ user: null });
    const profile = await mapUserProfileAsync(env, user);
    return jsonResponse({ user: profile });
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    const token = extractAuthToken(request);
    if (token) {
      const tokenHash = await sha256Hex(token);
      await env.DB.prepare('DELETE FROM user_sessions WHERE token_hash = ?').bind(tokenHash).run();
    }
    return jsonResponse({ ok: true }, 200, { 'Set-Cookie': buildClearSessionCookie(request) });
  }

  if (pathname === '/api/auth/email-reset-status' && method === 'GET') {
    return jsonResponse({ configured: Boolean(env.RESEND_API_KEY) });
  }

  if (pathname === '/api/auth/forgot-password' && method === 'POST') {
    const body = await readJsonBody<{ identifier?: string }>(request);
    const idf = String(body.identifier || '').trim();
    if (!idf) return errorResponse('Enter your username or email.', 400);
    const user = await getUserByUsernameOrEmail(env, idf);
    if (user && !user.is_banned) {
      const code = String(Math.floor(100_000 + Math.random() * 900_000));
      const codeHash = await sha256Hex(code);
      const now = new Date().toISOString();
      const expires = Date.now() + 15 * 60 * 1000;
      await env.DB.prepare(
        `INSERT INTO password_resets (id, user_id, email, code_hash, attempts, expires_at, created_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`
      )
        .bind(crypto.randomUUID(), user.id, user.email.trim().toLowerCase(), codeHash, expires, now)
        .run();

      if (env.RESEND_API_KEY) {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: env.MAIL_FROM || 'Royal Jutt <onboarding@resend.dev>',
            to: [user.email],
            subject: 'Royal Jutt Password Reset Code',
            text: `Your Royal Jutt password reset verification code is: ${code}\nIt expires in 15 minutes.`,
          }),
        }).catch(() => {});
      }
    }
    return jsonResponse({
      ok: true,
      message: 'If that account exists, a verification code has been sent to its registered email.',
    });
  }

  if (pathname === '/api/auth/reset-password' && method === 'POST') {
    const body = await readJsonBody<{ identifier?: string; code?: string; newPassword?: string }>(request);
    const idf = String(body.identifier || '').trim();
    const code = String(body.code || '').trim();
    const newPassword = String(body.newPassword || '');
    if (!idf || !code || newPassword.length < 6) {
      return errorResponse('Enter account, 6-digit code, and a 6+ character password.', 400);
    }
    const user = await getUserByUsernameOrEmail(env, idf);
    if (!user) return errorResponse('Invalid or expired reset code.', 400);

    const codeHash = await sha256Hex(code);
    const tokenRow = await env.DB.prepare(
      'SELECT * FROM password_resets WHERE user_id = ? AND code_hash = ? AND used_at IS NULL ORDER BY created_at DESC LIMIT 1'
    )
      .bind(user.id, codeHash)
      .first<{ id: string; expires_at: number | string }>();

    const expiresMs =
      typeof tokenRow?.expires_at === 'number'
        ? tokenRow.expires_at
        : Number(tokenRow?.expires_at || Date.parse(String(tokenRow?.expires_at || '')));
    if (!tokenRow || !Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
      return errorResponse('Invalid or expired reset code.', 400);
    }

    const pwHash = await hashPassword(newPassword);
    await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(pwHash, user.id).run();
    await env.DB.prepare('UPDATE password_resets SET used_at = ? WHERE id = ?')
      .bind(new Date().toISOString(), tokenRow.id)
      .run();
    await env.DB.prepare('DELETE FROM user_sessions WHERE user_id = ?').bind(user.id).run();

    const { token } = await createUserSession(env, user.id);
    const updated = (await getUserById(env, user.id))!;
    const profile = await mapUserProfileAsync(env, updated);
    return jsonResponse(
      { ok: true, user: profile, token },
      200,
      { 'Set-Cookie': buildSessionCookie(request, token) }
    );
  }

  if (pathname === '/api/auth/delete-account' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const body = await readJsonBody<{ password?: string }>(request);
    if (!body.password || !(await verifyPassword(body.password, user.password_hash))) {
      return errorResponse('Enter your current password to confirm account deletion.', 401);
    }
    await env.DB.prepare('UPDATE users SET agency_id = NULL WHERE agency_id = ?').bind(user.id).run();
    await env.DB.prepare('UPDATE users SET bd_id = NULL WHERE bd_id = ?').bind(user.id).run();
    await env.DB.prepare('DELETE FROM user_sessions WHERE user_id = ?').bind(user.id).run();
    await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();
    return jsonResponse({ ok: true }, 200, { 'Set-Cookie': buildClearSessionCookie(request) });
  }

  const personalParams = matchPath(pathname, '/api/users/:id/personal-page');
  if (personalParams && method === 'GET') {
    const target = await getUserById(env, personalParams.id);
    if (!target) return errorResponse('Member profile not found.', 404);
    return jsonResponse({ user: await mapPublicUserAsync(env, target) });
  }

  const visitUserParams = matchPath(pathname, '/api/users/:id/visit');
  if (visitUserParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (authRes.user.id !== visitUserParams.id) {
      await env.DB.prepare(
        'DELETE FROM user_profile_visits WHERE target_user_id = ? AND visitor_id = ?'
      )
        .bind(visitUserParams.id, authRes.user.id)
        .run();
      await env.DB.prepare(
        'INSERT INTO user_profile_visits (id, visitor_id, target_user_id, created_at) VALUES (?, ?, ?, ?)'
      )
        .bind(crypto.randomUUID(), authRes.user.id, visitUserParams.id, new Date().toISOString())
        .run();
    }
    return jsonResponse({ ok: true });
  }

  if (pathname === '/api/profile' && method === 'PATCH') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const body = await readJsonBody<{ displayName?: string; bio?: string; avatarUrl?: string }>(request);
    const nextDisplay =
      typeof body.displayName === 'string' && body.displayName.trim().length >= 2
        ? body.displayName.trim().slice(0, 32)
        : user.display_name;
    const nextBio = typeof body.bio === 'string' ? body.bio.trim().slice(0, 180) : user.bio;
    const nextAvatar =
      typeof body.avatarUrl === 'string' && body.avatarUrl.trim().length > 0
        ? body.avatarUrl.trim().slice(0, 2048)
        : user.avatar_url;

    await env.DB.prepare('UPDATE users SET display_name = ?, bio = ?, avatar_url = ? WHERE id = ?')
      .bind(nextDisplay, nextBio, nextAvatar, user.id)
      .run();
    const updated = (await getUserById(env, user.id))!;
    return jsonResponse({ user: await mapUserProfileAsync(env, updated) });
  }

  if (pathname === '/api/profile/avatar-upload' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const { filename, mimeType, bytes } = await readUploadBytes(request, 'avatar.jpg');
    if (bytes.length === 0 || bytes.length > 8 * 1024 * 1024) {
      return errorResponse('Profile image must be between 1 byte and 8 MB.', 400);
    }
    const ext = detectImageExt(filename, mimeType);
    if (!ext) {
      return errorResponse('Unsupported photo format. Use JPG, PNG, WebP, or GIF.', 400);
    }
    const uploaded = await putR2Buffer(
      env,
      'rooms',
      'avatars',
      `avatar_${user.id}${ext}`,
      bytes,
      ALLOWED_IMAGE_EXTS[ext] || 'image/jpeg'
    );
    await env.DB.prepare('UPDATE users SET avatar_url = ? WHERE id = ?')
      .bind(uploaded.url, user.id)
      .run();
    const updated = (await getUserById(env, user.id))!;
    return jsonResponse({ avatarUrl: uploaded.url, user: await mapUserProfileAsync(env, updated) }, 201);
  }

  if (pathname === '/api/decorations' && method === 'GET') {
    return jsonResponse({ items: DECORATION_CATALOG });
  }

  if ((pathname === '/api/decorations/unlock' || pathname === '/api/profile/decorations/unlock') && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const body = await readJsonBody<{ category?: DecorationCategory; itemId?: string; equip?: boolean }>(request);
    const item = DECORATION_CATALOG.find(
      (d) => d.category === body.category && d.id === body.itemId
    );
    if (!item) return errorResponse('Decoration item not found.', 404);

    const already = await isDecorationUnlocked(env, user, item.category, item.id);
    let spentCoins = 0;
    if (!already && item.cost > 0) {
      spentCoins = item.cost;
      await awardUserCoins(env, user.id, -item.cost, `Unlocked ${item.name}`, { category: 'store' });
    }
    const fresh = (await getUserById(env, user.id))!;
    const decState = parseUserDecorationsState(fresh);
    const key = makeDecorationKey(item.category, item.id);
    if (!decState.unlocked.includes(key)) decState.unlocked.push(key);
    if (body.equip !== false) {
      const cat = item.category;
      if (cat === 'frame') decState.equipped.frame = item.id;
      else if (cat === 'entry') decState.equipped.entryEffect = item.id as typeof decState.equipped.entryEffect;
      else if (cat === 'bubble') decState.equipped.chatBubble = item.id as typeof decState.equipped.chatBubble;
      else if (cat === 'mic_wave') decState.equipped.micWave = item.id as typeof decState.equipped.micWave;
      else if (cat === 'personal_bg') decState.equipped.personalBg = item.id as typeof decState.equipped.personalBg;
      else if (cat === 'room_bg') decState.equipped.roomTheme = item.id as typeof decState.equipped.roomTheme;
    }
    await env.DB.prepare('UPDATE users SET decorations_json = ? WHERE id = ?')
      .bind(JSON.stringify(decState), user.id)
      .run();
    return jsonResponse({
      user: await mapUserProfileAsync(env, (await getUserById(env, user.id))!),
      unlockedItem: item,
      spentCoins,
    });
  }

  if ((pathname === '/api/decorations/equip' || pathname === '/api/profile/decorations/equip') && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const body = await readJsonBody<{ category?: DecorationCategory; itemId?: string }>(request);
    if (!body.category || !body.itemId) return errorResponse('Category and itemId are required.', 400);

    const unlocked = await isDecorationUnlocked(env, user, body.category, body.itemId);
    const customFrame =
      body.category === 'frame'
        ? await env.DB.prepare('SELECT id FROM custom_frames WHERE id = ? AND enabled = 1').bind(body.itemId).first()
        : null;
    if (!unlocked && !customFrame && !isOwnerUser(user, env)) {
      return errorResponse('Unlock this decoration before equipping it.', 403);
    }
    const decState = parseUserDecorationsState(user);
    if (body.category === 'frame') decState.equipped.frame = body.itemId;
    else if (body.category === 'entry') decState.equipped.entryEffect = body.itemId as typeof decState.equipped.entryEffect;
    else if (body.category === 'bubble') decState.equipped.chatBubble = body.itemId as typeof decState.equipped.chatBubble;
    else if (body.category === 'mic_wave') decState.equipped.micWave = body.itemId as typeof decState.equipped.micWave;
    else if (body.category === 'personal_bg') decState.equipped.personalBg = body.itemId as typeof decState.equipped.personalBg;
    else if (body.category === 'room_bg') decState.equipped.roomTheme = body.itemId as typeof decState.equipped.roomTheme;

    await env.DB.prepare('UPDATE users SET decorations_json = ? WHERE id = ?')
      .bind(JSON.stringify(decState), user.id)
      .run();
    return jsonResponse({ user: await mapUserProfileAsync(env, (await getUserById(env, user.id))!) });
  }

  if (pathname === '/api/progression/config' && method === 'GET') {
    return jsonResponse({ config: await getProgressionSettings(env) });
  }

  if (pathname === '/api/frames/catalog' && method === 'GET') {
    return jsonResponse({ frames: await listCustomFrames(env, true) });
  }

  const frameBuyParams = matchPath(pathname, '/api/frames/:id/purchase');
  if (frameBuyParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const body = await readJsonBody<{ equip?: boolean }>(request);
    const frame = await env.DB.prepare('SELECT id, name, price_coins, membership_level FROM custom_frames WHERE id = ? AND enabled = 1')
      .bind(frameBuyParams.id)
      .first<{ id: string; name: string; price_coins: number; membership_level: string | null }>();
    if (!frame) return errorResponse('Frame not found.', 404);

    const dec = parseUserDecorationsState(user);
    const key = `frame:${frame.id}`;
    const vip = normalizeVipTier(user.vip_tier);
    const freeByVip =
      (frame.membership_level === 'vip' && (vip === 'vip' || vip === 'svip')) ||
      (frame.membership_level === 'svip' && vip === 'svip');
    const framePrice = Number(frame.price_coins || 0);
    if (!dec.unlocked.includes(key) && !freeByVip && framePrice > 0) {
      await awardUserCoins(env, user.id, -framePrice, `Purchased frame: ${frame.name}`, { category: 'store' });
    }
    const fresh = (await getUserById(env, user.id))!;
    const freshDec = parseUserDecorationsState(fresh);
    if (!freshDec.unlocked.includes(key)) freshDec.unlocked.push(key);
    if (body.equip !== false) freshDec.equipped.frame = frame.id;
    await env.DB.prepare('UPDATE users SET decorations_json = ? WHERE id = ?')
      .bind(JSON.stringify(freshDec), user.id)
      .run();
    return jsonResponse({ user: await mapUserProfileAsync(env, (await getUserById(env, user.id))!) });
  }

  if (pathname === '/api/control/status' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const envPass = (env.SUPER_ADMIN_PASSCODE || '').trim();
    const savedHash = await getAppSetting(env, 'super_admin_passcode_hash');
    const row = await env.DB.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'super_admin'").first<{ cnt: number }>();
    const hasSuperAdmin = Number(row?.cnt || 0) > 0;
    return jsonResponse({
      role: authRes.user.role,
      hasSuperAdmin,
      envPasscodeConfigured: envPass.length >= 6,
      hasSavedPasscode: Boolean(savedHash),
      firstRunAvailable: !envPass && !hasSuperAdmin && !savedHash,
    });
  }

  if (pathname === '/api/control/claim-super-admin' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const body = await readJsonBody<{ passcode?: string }>(request);
    const passcode = String(body.passcode || '').trim();
    if (passcode.length < 6) return errorResponse('Master passcode must be at least 6 characters.', 400);

    const envPass = (env.SUPER_ADMIN_PASSCODE || '').trim();
    const savedHash = await getAppSetting(env, 'super_admin_passcode_hash');
    const row = await env.DB.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'super_admin'").first<{ cnt: number }>();
    const hasSuperAdmin = Number(row?.cnt || 0) > 0;

    if (envPass.length >= 6) {
      if (passcode !== envPass) return errorResponse('Invalid master passcode.', 403);
    } else if (!hasSuperAdmin && !savedHash) {
      await setAppSetting(env, 'super_admin_passcode_hash', await hashPassword(passcode));
    } else if (!savedHash || !(await verifyPassword(passcode, savedHash))) {
      return errorResponse('Invalid master passcode.', 403);
    }

    await env.DB.prepare("UPDATE users SET role = 'super_admin' WHERE id = ?").bind(user.id).run();
    await logAdminAction(env, user.id, user.display_name, 'SUPER_ADMIN_CLAIM', user.display_name, 'Claimed Super Admin control');
    return jsonResponse({ user: await mapUserProfileAsync(env, (await getUserById(env, user.id))!) });
  }

  if (pathname === '/api/control/change-super-admin-passcode' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (authRes.user.role !== 'super_admin') return errorResponse('Owner access required.', 403);
    const envPass = (env.SUPER_ADMIN_PASSCODE || '').trim();
    if (envPass.length >= 6) {
      return errorResponse('Master passcode is locked by SUPER_ADMIN_PASSCODE environment variable.', 400);
    }
    const body = await readJsonBody<{ currentPasscode?: string; newPasscode?: string }>(request);
    const cur = String(body.currentPasscode || '');
    const next = String(body.newPasscode || '').trim();
    if (next.length < 6) return errorResponse('New master passcode must be 6+ characters.', 400);
    const savedHash = await getAppSetting(env, 'super_admin_passcode_hash');
    const okMaster = Boolean(savedHash && (await verifyPassword(cur.trim(), savedHash)));
    const okPw = await verifyPassword(cur, authRes.user.password_hash);
    if (!okMaster && !okPw) return errorResponse('Current passcode is incorrect.', 403);
    await setAppSetting(env, 'super_admin_passcode_hash', await hashPassword(next));
    return jsonResponse({ ok: true, hasSavedPasscode: true });
  }

  return null;
}
