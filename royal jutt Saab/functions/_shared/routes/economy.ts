import { isOwnerUser, requireAuth } from '../auth.ts';
import { errorResponse, jsonResponse, matchPath, readJsonBody, type PagesEnv } from '../cfTypes.ts';
import {
  awardUserCoins,
  getAppSetting,
  getCoinExchangeSettings,
  getGiftOverrides,
  getResolvedGiftCatalog,
  getUserById,
  logAdminAction,
  mapPublicUserAsync,
  mapUserProfileAsync,
  normalizeVipTier,
  parseJsonStringArray,
  setAppSetting,
} from '../dbHelpers.ts';
import { ALLOWED_GIFT_MEDIA_EXTS, putR2Buffer, readUploadBytes } from '../r2.ts';
import type { GiftCategory, GiftItem } from '../../../src/shared/types.ts';

const PAYPAL_PACKAGES = [
  { id: 'royal-starter', name: 'Royal Starter', coins: 100_000, bonusCoins: 10_000, priceUsd: 1.99 },
  { id: 'royal-champion', name: 'Royal Champion', coins: 500_000, bonusCoins: 75_000, priceUsd: 7.99 },
  { id: 'royal-emperor', name: 'Royal Emperor', coins: 1_000_000, bonusCoins: 200_000, priceUsd: 14.99 },
  { id: 'royal-sovereign', name: 'Royal Sovereign', coins: 5_000_000, bonusCoins: 1_000_000, priceUsd: 49.99 },
];

async function getPayPalToken(env: PagesEnv): Promise<string> {
  const id = (env.PAYPAL_CLIENT_ID || '').trim();
  const secret = (env.PAYPAL_CLIENT_SECRET || '').trim();
  if (!id || !secret) throw new Error('PayPal credentials are not configured.');
  const base = (env.PAYPAL_ENVIRONMENT || 'live').toLowerCase() === 'sandbox'
    ? 'https://api-m.sandbox.paypal.com'
    : 'https://api-m.paypal.com';
  const creds = btoa(`${id}:${secret}`);
  const resp = await fetch(`${base}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${creds}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  const data = (await resp.json()) as { access_token?: string; error_description?: string };
  if (!resp.ok || !data.access_token) throw new Error(data.error_description || 'PayPal auth failed.');
  return data.access_token;
}

export async function handleEconomyRoutes(
  request: Request,
  env: PagesEnv,
  pathname: string
): Promise<Response | null> {
  const method = request.method.toUpperCase();

  // Wallet Summary
  if ((pathname === '/api/wallet' || pathname === '/api/wallet/summary') && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const historyRes = await env.DB.prepare(
      'SELECT * FROM coin_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 60'
    )
      .bind(user.id)
      .all<Record<string, unknown>>();
    const exRes = await env.DB.prepare(
      'SELECT * FROM coin_exchanges WHERE user_id = ? ORDER BY created_at DESC LIMIT 40'
    )
      .bind(user.id)
      .all<Record<string, unknown>>();
    const exchangeHistory = (exRes.results || []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      amount: Number(r.source_amount ?? r.amount ?? 0),
      rate: Number(r.rate_from ?? r.rate ?? 100),
      convertedUnits: Number(r.received_amount ?? r.converted_units ?? 0),
      ownCoinsAfter: Number(r.own_coins_after || 0),
      exchangeCoinsAfter: Number(r.exchange_coins_after || 0),
      status: 'completed',
      createdAt: r.created_at,
    }));

    return jsonResponse({
      user: await mapUserProfileAsync(env, user),
      exchangeSettings: await getCoinExchangeSettings(env),
      exchanges: exchangeHistory,
      exchangeHistory,
      history: (historyRes.results || []).map((r) => ({
        id: r.id,
        userId: r.user_id,
        amount: Number(r.amount || 0),
        reason: r.reason,
        balanceAfter: Number(r.balance_after || 0),
        category: r.category || 'treasury',
        createdAt: r.created_at,
      })),
    });
  }

  if (pathname === '/api/wallet/daily-bonus' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const nowMs = Date.now();
    const lastMs = user.last_daily_bonus_at ? Date.parse(user.last_daily_bonus_at) : 0;
    if (lastMs && nowMs - lastMs < 24 * 60 * 60 * 1000) {
      return errorResponse('Daily check-in already claimed. Come back after 24 hours.', 429);
    }
    const vip = normalizeVipTier(user.vip_tier);
    const amount = vip === 'svip' ? 100_000 : vip === 'vip' ? 50_000 : 10_000;
    await env.DB.prepare('UPDATE users SET last_daily_bonus_at = ?, xp = xp + 50 WHERE id = ?')
      .bind(new Date().toISOString(), user.id)
      .run();
    const updated = await awardUserCoins(env, user.id, amount, `Daily Royal Bonus (${vip.toUpperCase()})`, { category: 'bonus' });
    return jsonResponse({ amount, awarded: amount, user: await mapUserProfileAsync(env, updated) });
  }

  if (pathname === '/api/wallet/exchange' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const exRes = await env.DB.prepare('SELECT * FROM coin_exchanges WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
      .bind(authRes.user.id).all<Record<string, unknown>>();
    return jsonResponse({
      exchangeSettings: await getCoinExchangeSettings(env),
      exchangeHistory: (exRes.results || []).map((r) => ({
        id: r.id,
        userId: r.user_id,
        amount: Number(r.source_amount ?? r.amount ?? 0),
        rate: Number(r.rate_from ?? r.rate ?? 100),
        convertedUnits: Number(r.received_amount ?? r.converted_units ?? 0),
        ownCoinsAfter: Number(r.own_coins_after || 0),
        exchangeCoinsAfter: Number(r.exchange_coins_after || 0),
        status: 'completed',
        createdAt: r.created_at,
      })),
    });
  }

  if (pathname === '/api/wallet/exchange' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const body = await readJsonBody<{ amount?: number; idempotencyKey?: string }>(request);
    const amount = Math.floor(Number(body.amount || 0));
    const settings = await getCoinExchangeSettings(env);
    if (!settings.enabled) return errorResponse('Coin exchange is currently paused.', 403);
    if (amount < settings.minExchangeAmount || amount > 100_000_000) {
      return errorResponse(`Amount must be between ${settings.minExchangeAmount} and 100,000,000.`, 400);
    }
    if (user.coins < amount) return errorResponse('Insufficient Own Coins.', 400);

    const idemKey = (body.idempotencyKey || crypto.randomUUID()).trim();
    const dup = await env.DB.prepare('SELECT * FROM coin_exchanges WHERE user_id = ? AND idempotency_key = ?')
      .bind(user.id, idemKey)
      .first<Record<string, unknown>>();
    if (dup) {
      return jsonResponse({
        duplicate: true,
        user: await mapUserProfileAsync(env, (await getUserById(env, user.id))!),
        record: dup,
        exchange: dup,
        exchangeSettings: settings,
        exchangeHistory: [],
      });
    }

    const receivedAmount = Math.floor((amount * settings.rateToExchangeCoins) / Math.max(1, settings.rateFromCoins));
    const updated = await awardUserCoins(env, user.id, -amount, 'Converted Own Coins to Exchange Coins', { category: 'treasury' });
    const nextEx = Number(updated.exchange_coins || 0) + receivedAmount;
    const rate = Math.max(1, Math.floor(settings.rateFromCoins / Math.max(1, settings.rateToExchangeCoins)));
    await env.DB.prepare('UPDATE users SET exchange_coins = ? WHERE id = ?').bind(nextEx, user.id).run();
    const exId = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO coin_exchanges (id, user_id, idempotency_key, source_amount, received_amount, rate_from, rate_to, own_coins_after, exchange_coins_after, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(exId, user.id, idemKey, amount, receivedAmount, settings.rateFromCoins, settings.rateToExchangeCoins, updated.coins, nextEx, now)
      .run();

    const finalUser = (await getUserById(env, user.id))!;
    const exRec = {
      id: exId,
      userId: user.id,
      amount,
      rate,
      convertedUnits: Math.floor(amount / 2),
      ownCoinsAfter: finalUser.coins,
      exchangeCoinsAfter: finalUser.exchange_coins,
      status: 'completed',
      createdAt: now,
    };
    return jsonResponse({
      duplicate: false,
      user: await mapUserProfileAsync(env, finalUser),
      record: exRec,
      exchange: exRec,
      exchangeSettings: settings,
      exchangeHistory: [exRec],
    });
  }

  // Gifts Catalog & Upload ('royal-jutt-gifts')
  if (pathname === '/api/gifts' && method === 'GET') {
    return jsonResponse(await getResolvedGiftCatalog(env, { includeDisabled: false }));
  }

  if (pathname === '/api/control/gifts' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && !parseJsonStringArray(authRes.user.permissions_json).includes('manage_games_gifts')) {
      return errorResponse('Gift management access required.', 403);
    }
    return jsonResponse(await getResolvedGiftCatalog(env, { includeDisabled: true }));
  }

  if (pathname === '/api/gifts/upload-media' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && !parseJsonStringArray(authRes.user.permissions_json).includes('manage_games_gifts')) {
      return errorResponse('Owner or Gift Admin access required.', 403);
    }
    const { filename, mimeType, bytes } = await readUploadBytes(request, 'gift_media.mp4');
    if (bytes.length === 0 || bytes.length > 20 * 1024 * 1024) {
      return errorResponse('Gift video or image must be between 1 byte and 20 MB.', 400);
    }
    const lowerName = filename.trim().toLowerCase();
    const dot = lowerName.lastIndexOf('.');
    let ext = dot >= 0 && ALLOWED_GIFT_MEDIA_EXTS[lowerName.slice(dot)] ? lowerName.slice(dot) : '';
    if (!ext) {
      const m = mimeType.toLowerCase();
      if (m.includes('mp4')) ext = '.mp4';
      else if (m.includes('webm')) ext = '.webm';
      else if (m.includes('quicktime')) ext = '.mov';
      else if (m.includes('gif')) ext = '.gif';
      else if (m.includes('png')) ext = '.png';
      else if (m.includes('webp')) ext = '.webp';
      else if (m.includes('jpeg') || m.includes('jpg')) ext = '.jpg';
    }
    if (!ext || !ALLOWED_GIFT_MEDIA_EXTS[ext]) {
      return errorResponse('Unsupported gift format. Use MP4, WebM, MOV, GIF, PNG, or JPG.', 400);
    }
    const meta = ALLOWED_GIFT_MEDIA_EXTS[ext];
    const uploaded = await putR2Buffer(env, 'gifts', 'gifts', `gift${ext}`, bytes, meta.mime);
    return jsonResponse({ mediaUrl: uploaded.url, mediaType: meta.mediaType }, 201);
  }

  if (pathname === '/api/gifts' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    if (!isOwnerUser(user, env) && !parseJsonStringArray(user.permissions_json).includes('manage_games_gifts')) {
      return errorResponse('Gift management access required.', 403);
    }
    const b = await readJsonBody<{
      name?: string;
      category?: GiftCategory;
      cost?: number;
      emoji?: string;
      description?: string;
      mediaUrl?: string | null;
      mediaType?: 'video' | 'image' | 'emoji';
    }>(request);
    const cleanName = String(b.name || '').trim().slice(0, 48);
    if (cleanName.length < 2) return errorResponse('Gift name must be at least 2 characters.', 400);
    const cost = Math.max(1, Math.floor(Number(b.cost || 100)));
    const giftId = `custom-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const videoUrl = b.mediaUrl ? String(b.mediaUrl).trim().slice(0, 2048) : null;
    const mediaType = videoUrl && (b.mediaType === 'video' || b.mediaType === 'image') ? b.mediaType : 'emoji';

    await env.DB.prepare(
      `INSERT INTO custom_gifts (id, creator_id, creator_name, name, category, cost, emoji, description, video_url, media_type, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        giftId,
        user.id,
        user.display_name,
        cleanName,
        b.category || 'exclusive',
        cost,
        String(b.emoji || '🎬').slice(0, 12),
        String(b.description || `Created by ${user.display_name}`).slice(0, 160),
        videoUrl,
        mediaType,
        now
      )
      .run();

    const gift: GiftItem = {
      id: giftId,
      name: cleanName,
      category: (b.category || 'exclusive') as GiftCategory,
      cost,
      accent: 'gold',
      emoji: String(b.emoji || '🎬').slice(0, 12),
      description: String(b.description || '').slice(0, 160),
      videoUrl,
      mediaType,
      creatorId: user.id,
      creatorName: user.display_name,
      enabled: true,
      isBuiltIn: false,
    };
    await logAdminAction(env, user.id, user.display_name, 'GIFT_CREATE', cleanName, `Cost=${cost}`);
    return jsonResponse({ gift }, 201);
  }

  const ctrlGiftPatch = matchPath(pathname, '/api/control/gifts/:id');
  if (ctrlGiftPatch && (method === 'PATCH' || method === 'PUT')) {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && !parseJsonStringArray(authRes.user.permissions_json).includes('manage_games_gifts')) {
      return errorResponse('Gift management access required.', 403);
    }
    const body = await readJsonBody<Partial<GiftItem> & { enabled?: boolean; videoUrl?: string | null }>(request);
    const overrides = await getGiftOverrides(env);
    overrides[ctrlGiftPatch.id] = {
      ...(overrides[ctrlGiftPatch.id] || {}),
      ...body,
      disabled: body.enabled === false ? true : body.enabled === true ? false : overrides[ctrlGiftPatch.id]?.disabled,
    };
    await setAppSetting(env, 'gift_catalog_overrides', JSON.stringify(overrides));
    const catalog = await getResolvedGiftCatalog(env, { includeDisabled: true });
    const gift = [...catalog.builtIn, ...catalog.custom].find((g) => g.id === ctrlGiftPatch.id) || null;
    return jsonResponse({ gift });
  }

  const giftDelParams = matchPath(pathname, '/api/gifts/:id');
  if (giftDelParams && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    await env.DB.prepare('DELETE FROM custom_gifts WHERE id = ?').bind(giftDelParams.id).run();
    const overrides = await getGiftOverrides(env);
    if (overrides[giftDelParams.id]) {
      delete overrides[giftDelParams.id];
      await setAppSetting(env, 'gift_catalog_overrides', JSON.stringify(overrides));
    }
    return jsonResponse({ deleted: true, id: giftDelParams.id });
  }

  if (pathname === '/api/control/gifts/export' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    const catalog = await getResolvedGiftCatalog(env, { includeDisabled: true });
    return jsonResponse({ exportedAt: new Date().toISOString(), builtIn: catalog.builtIn, custom: catalog.custom });
  }

  if ((pathname === '/api/control/gifts/restore' || pathname === '/api/control/gifts/sync-from-cloud') && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    const body = await readJsonBody<{ gifts?: GiftItem[] }>(request);
    const items = Array.isArray(body.gifts) ? body.gifts : [];
    let count = 0;
    for (const g of items) {
      if (!g?.id || !g?.name || g.isBuiltIn) continue;
      await env.DB.prepare(
        `INSERT INTO custom_gifts (id, creator_id, creator_name, name, category, cost, emoji, description, video_url, media_type, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, category = excluded.category, cost = excluded.cost, emoji = excluded.emoji, description = excluded.description, video_url = excluded.video_url, media_type = excluded.media_type`
      )
        .bind(
          g.id,
          g.creatorId || authRes.user.id,
          g.creatorName || authRes.user.display_name,
          g.name,
          g.category || 'exclusive',
          Math.max(1, Math.floor(Number(g.cost) || 100)),
          g.emoji || '🎁',
          g.description || '',
          g.videoUrl || null,
          g.mediaType || 'emoji',
          new Date().toISOString()
        )
        .run();
      count++;
    }
    return jsonResponse({
      restored: count,
      synced: count,
      catalog: await getResolvedGiftCatalog(env, { includeDisabled: true }),
    });
  }

  if (pathname === '/api/control/gift-admins' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    const rows = await env.DB.prepare(
      "SELECT * FROM users WHERE is_banned = 0 ORDER BY CASE WHEN role = 'super_admin' THEN 0 WHEN role = 'admin' THEN 1 ELSE 2 END, created_at DESC LIMIT 200"
    ).all<Record<string, unknown>>();
    const admins = [];
    for (const r of rows.results || []) {
      const pub = await mapPublicUserAsync(env, r as unknown as Parameters<typeof mapPublicUserAsync>[1]);
      admins.push({
        id: pub.id,
        username: pub.username,
        displayName: pub.displayName,
        email: String(r.email || ''),
        role: pub.role,
        isOwner: Boolean(pub.isOwner),
        canManageGifts: Boolean(pub.canManageGifts),
        explicitGiftPerm: (pub.permissions || []).includes('manage_games_gifts'),
      });
    }
    return jsonResponse({ admins });
  }

  const giftAdminToggle = matchPath(pathname, '/api/control/gift-admins/:userId');
  if (giftAdminToggle && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    const target = await getUserById(env, giftAdminToggle.userId);
    if (!target) return errorResponse('User not found.', 404);
    const body = await readJsonBody<{ canManageGifts?: boolean }>(request);
    const current = parseJsonStringArray(target.permissions_json);
    const next = body.canManageGifts
      ? Array.from(new Set([...current, 'manage_games_gifts']))
      : current.filter((p) => p !== 'manage_games_gifts');
    await env.DB.prepare('UPDATE users SET permissions_json = ? WHERE id = ?')
      .bind(JSON.stringify(next), target.id)
      .run();
    return jsonResponse({ user: await mapUserProfileAsync(env, (await getUserById(env, target.id))!) });
  }

  if (pathname === '/api/gifts/inventory' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const rows = await env.DB.prepare('SELECT * FROM user_gift_inventory WHERE user_id = ? AND quantity > 0')
      .bind(authRes.user.id)
      .all<Record<string, unknown>>();
    return jsonResponse({
      items: (rows.results || []).map((r) => ({
        giftId: r.gift_id,
        giftName: r.gift_name,
        giftEmoji: r.emoji,
        giftCost: Number(r.unit_cost || 0),
        category: r.category || 'classic',
        videoUrl: r.video_url || null,
        thumbnailUrl: r.thumbnail_url || null,
        mediaType: r.media_type || 'emoji',
        quantity: Number(r.quantity || 0),
        updatedAt: r.updated_at,
      })),
    });
  }

  if (pathname === '/api/gifts/inventory/buy' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const body = await readJsonBody<{ giftId?: string; quantity?: number }>(request);
    const qty = Math.max(1, Math.min(999, Math.floor(Number(body.quantity || 1))));
    const cat = await getResolvedGiftCatalog(env, { includeDisabled: false });
    const gift = [...cat.builtIn, ...cat.custom].find((g) => g.id === body.giftId);
    if (!gift) return errorResponse('Gift not found.', 404);
    const totalCost = gift.cost * qty;
    const updated = await awardUserCoins(env, user.id, -totalCost, `Bought ${qty}x ${gift.name}`, { category: 'gifts' });
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO user_gift_inventory (id, user_id, gift_id, gift_name, category, unit_cost, emoji, media_type, video_url, thumbnail_url, quantity, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, gift_id) DO UPDATE SET quantity = user_gift_inventory.quantity + excluded.quantity, updated_at = excluded.updated_at`
    )
      .bind(crypto.randomUUID(), user.id, gift.id, gift.name, gift.category || 'classic', gift.cost, gift.emoji, gift.mediaType || 'emoji', gift.videoUrl || null, gift.thumbnailUrl || null, qty, now)
      .run();
    const invRows = await env.DB.prepare('SELECT * FROM user_gift_inventory WHERE user_id = ? AND quantity > 0')
      .bind(user.id)
      .all<Record<string, unknown>>();
    return jsonResponse({
      user: await mapUserProfileAsync(env, updated),
      totalCost,
      items: (invRows.results || []).map((r) => ({
        giftId: r.gift_id,
        giftName: r.gift_name,
        giftEmoji: r.emoji,
        giftCost: Number(r.unit_cost || 0),
        category: r.category || 'classic',
        videoUrl: r.video_url || null,
        thumbnailUrl: r.thumbnail_url || null,
        mediaType: r.media_type || 'emoji',
        quantity: Number(r.quantity || 0),
        updatedAt: r.updated_at,
      })),
    }, 201);
  }

  // PayPal Coin Store
  if (pathname === '/api/paypal/create-order' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const body = await readJsonBody<{ packageId?: string; returnUrl?: string; cancelUrl?: string }>(request);
    const pkg = PAYPAL_PACKAGES.find((p) => p.id === body.packageId);
    if (!pkg) return errorResponse('Invalid coin package.', 400);
    try {
      const token = await getPayPalToken(env);
      const base = (env.PAYPAL_ENVIRONMENT || 'live').toLowerCase() === 'sandbox'
        ? 'https://api-m.sandbox.paypal.com'
        : 'https://api-m.paypal.com';
      const resp = await fetch(`${base}/v2/checkout/orders`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intent: 'CAPTURE',
          purchase_units: [{
            reference_id: pkg.id,
            description: `${pkg.name} - Royal Jutt Coins`,
            custom_id: user.id,
            amount: { currency_code: 'USD', value: pkg.priceUsd.toFixed(2) },
          }],
          application_context: {
            brand_name: 'Royal Jutt',
            user_action: 'PAY_NOW',
            return_url: body.returnUrl || new URL(request.url).origin,
            cancel_url: body.cancelUrl || new URL(request.url).origin,
          },
        }),
      });
      const order = (await resp.json()) as { id?: string; links?: Array<{ rel?: string; href?: string }>; message?: string };
      if (!resp.ok || !order.id) return errorResponse(order.message || 'PayPal order failed.', 400);
      const approvalUrl = order.links?.find((l) => l.rel === 'approve')?.href;
      if (!approvalUrl) return errorResponse('No PayPal approval URL.', 400);

      await env.DB.prepare(
        `INSERT INTO paypal_orders (order_id, user_id, package_id, package_name, coins, bonus_coins, coins_credited, amount_usd, currency, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'USD', 'CREATED', ?)`
      )
        .bind(order.id, user.id, pkg.id, pkg.name, pkg.coins, pkg.bonusCoins, pkg.coins + pkg.bonusCoins, pkg.priceUsd.toFixed(2), new Date().toISOString())
        .run();

      return jsonResponse({ orderId: order.id, approvalUrl });
    } catch (err) {
      return errorResponse(err instanceof Error ? err.message : 'PayPal unavailable.', 400);
    }
  }

  if (pathname === '/api/paypal/capture-order' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const body = await readJsonBody<{ orderId?: string }>(request);
    const orderId = String(body.orderId || '').trim();
    const existing = await env.DB.prepare('SELECT * FROM paypal_orders WHERE order_id = ?')
      .bind(orderId)
      .first<Record<string, unknown>>();
    if (!existing) return errorResponse('Order not found.', 404);
    if (existing.user_id !== user.id) return errorResponse('Order belongs to another user.', 403);
    if (existing.status === 'COMPLETED') {
      return jsonResponse({
        duplicate: true,
        coinsCredited: Number(existing.coins_credited || 0),
        ownCoins: Number(existing.own_coins_after || user.coins),
      });
    }
    try {
      const token = await getPayPalToken(env);
      const base = (env.PAYPAL_ENVIRONMENT || 'live').toLowerCase() === 'sandbox'
        ? 'https://api-m.sandbox.paypal.com'
        : 'https://api-m.paypal.com';
      const resp = await fetch(`${base}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: '{}',
      });
      const cap = (await resp.json()) as { status?: string; purchase_units?: Array<{ payments?: { captures?: Array<{ id?: string }> } }> };
      if (!resp.ok || cap.status !== 'COMPLETED') return errorResponse('PayPal payment incomplete.', 400);
      const captureId = cap.purchase_units?.[0]?.payments?.captures?.[0]?.id || '';
      const credited = Number(existing.coins_credited || 0);
      const updated = await awardUserCoins(env, user.id, credited, `PayPal: ${existing.package_name}`, { category: 'treasury' });
      await env.DB.prepare(
        "UPDATE paypal_orders SET status = 'COMPLETED', capture_id = ?, own_coins_after = ?, captured_at = ? WHERE order_id = ?"
      )
        .bind(captureId, updated.coins, new Date().toISOString(), orderId)
        .run();
      return jsonResponse({ duplicate: false, coinsCredited: credited, ownCoins: updated.coins });
    } catch (err) {
      return errorResponse(err instanceof Error ? err.message : 'Unable to capture order.', 400);
    }
  }

  // Host Center
  if (pathname === '/api/host-center' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const rawSettings = await getAppSetting(env, 'host_center_settings');
    const settings = rawSettings ? JSON.parse(rawSettings) : {
      exchangeRatePercent: 50,
      minWithdrawCoins: 10000,
      maxWithdrawCoins: 50000000,
      autoApproveLimitCoins: 0,
      hostTeamBonusPercent: 5,
      supportNotice: 'Verify your payout account carefully before requesting a coin withdrawal.',
      allowBankTransfer: true,
      allowMobileWallet: true,
      allowCryptoUsdt: false,
    };
    const hostRec = await env.DB.prepare('SELECT * FROM host_profiles WHERE user_id = ?')
      .bind(user.id)
      .first<Record<string, unknown>>();
    const bankAccs = await env.DB.prepare('SELECT * FROM host_bank_accounts WHERE user_id = ? ORDER BY created_at DESC')
      .bind(user.id)
      .all<Record<string, unknown>>();
    const withdrawals = await env.DB.prepare('SELECT * FROM host_withdrawals WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
      .bind(user.id)
      .all<Record<string, unknown>>();
    const team = await env.DB.prepare(
      `SELECT ht.member_user_id, ht.joined_at, u.username, u.display_name, u.avatar_url, u.gifts_received_value
       FROM host_team_members ht JOIN users u ON u.id = ht.member_user_id WHERE ht.leader_user_id = ?`
    )
      .bind(user.id)
      .all<Record<string, unknown>>();

    return jsonResponse({
      settings,
      host: hostRec || { userId: user.id, status: 'pending', hostLevel: 'Rising Host', salaryTier: 'Standard', bio: '' },
      bankAccounts: bankAccs.results || [],
      withdrawals: withdrawals.results || [],
      team: team.results || [],
    });
  }

  if (pathname === '/api/host-center/profile' && (method === 'POST' || method === 'PUT')) {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const body = await readJsonBody<{ bio?: string; agencyName?: string; preferredGame?: string }>(request);
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO host_profiles (user_id, bio, agency_name, preferred_game, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET bio = excluded.bio, agency_name = excluded.agency_name, preferred_game = excluded.preferred_game, updated_at = excluded.updated_at`
    )
      .bind(user.id, String(body.bio || '').slice(0, 300), String(body.agencyName || '').slice(0, 80), String(body.preferredGame || '').slice(0, 80), now)
      .run();
    return jsonResponse({ ok: true, user: await mapUserProfileAsync(env, user) });
  }

  if (pathname === '/api/host-center/team' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const body = await readJsonBody<{ identifier?: string }>(request);
    const q = String(body.identifier || '').trim().replace(/^@+/, '').toLowerCase();
    const target = await env.DB.prepare('SELECT * FROM users WHERE LOWER(username) = ? OR LOWER(email) = ? OR id = ?')
      .bind(q, q, String(body.identifier || '').trim()).first<Record<string, unknown>>();
    if (!target) return errorResponse('Member not found.', 404);
    await env.DB.prepare('INSERT OR REPLACE INTO host_team_members (leader_user_id, member_user_id, joined_at) VALUES (?, ?, ?)')
      .bind(authRes.user.id, String(target.id), new Date().toISOString()).run();
    return jsonResponse({ member: await mapPublicUserAsync(env, target as never), ok: true }, 201);
  }

  const teamDel = matchPath(pathname, '/api/host-center/team/:memberId');
  if (teamDel && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    await env.DB.prepare('DELETE FROM host_team_members WHERE leader_user_id = ? AND member_user_id = ?')
      .bind(authRes.user.id, teamDel.memberId).run();
    return jsonResponse({ ok: true });
  }

  if (pathname === '/api/host-center/bank-accounts' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const b = await readJsonBody<Record<string, string>>(request);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO host_bank_accounts (id, user_id, bank_name, account_title, account_number, iban_or_routing, country, method_type, is_default, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    )
      .bind(id, user.id, b.bankName || '', b.accountTitle || '', b.accountNumber || '', b.ibanOrRouting || b.swiftOrIban || '', b.country || 'Pakistan', b.methodType || b.method || 'bank', now, now)
      .run();
    return jsonResponse({ ok: true, account: { id, ...b, createdAt: now } }, 201);
  }

  const bankDel = matchPath(pathname, '/api/host-center/bank-accounts/:id');
  if (bankDel && method === 'PUT') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<Record<string, string>>(request);
    await env.DB.prepare(
      'UPDATE host_bank_accounts SET method_type = ?, account_title = ?, account_number = ?, bank_name = ?, country = ?, iban_or_routing = ?, updated_at = ? WHERE id = ? AND user_id = ?'
    )
      .bind(b.methodType || b.method || 'bank', b.accountTitle || '', b.accountNumber || '', b.bankName || '', b.country || 'Pakistan', b.ibanOrRouting || b.swiftOrIban || '', new Date().toISOString(), bankDel.id, authRes.user.id)
      .run();
    return jsonResponse({ ok: true, account: { id: bankDel.id, ...b } });
  }
  if (bankDel && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    await env.DB.prepare('DELETE FROM host_bank_accounts WHERE id = ? AND user_id = ?')
      .bind(bankDel.id, authRes.user.id)
      .run();
    return jsonResponse({ ok: true });
  }

  if (pathname === '/api/host-center/exchange' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const body = await readJsonBody<{ diamondsAmount?: number }>(request);
    const amount = Math.max(100, Math.floor(Number(body.diamondsAmount || 0)));
    if (Number(user.diamonds ?? user.host_earnings_coins ?? 0) < amount) {
      return errorResponse('Insufficient host earnings.', 400);
    }
    const ownCoins = Math.floor(amount * 0.5);
    await env.DB.prepare('UPDATE users SET diamonds = diamonds - ? WHERE id = ?')
      .bind(amount, user.id).run();
    const updated = await awardUserCoins(env, user.id, ownCoins, 'Host Earnings Exchange', { category: 'treasury' });
    return jsonResponse({ duplicate: false, user: await mapUserProfileAsync(env, updated), diamondExchanges: [] }, 201);
  }

  if (pathname === '/api/host-center/rewards/claim' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const body = await readJsonBody<{ taskId?: string }>(request);
    const bonus = 5000;
    const updated = await awardUserCoins(env, authRes.user.id, bonus, `Host Task Reward (${body.taskId || 'daily'})`, { category: 'bonus' });
    return jsonResponse({ awardedDiamonds: bonus, claim: { id: crypto.randomUUID(), taskId: body.taskId || 'daily' }, user: await mapUserProfileAsync(env, updated) });
  }

  if ((pathname === '/api/host-center/withdraw' || pathname === '/api/host-center/withdrawals') && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const body = await readJsonBody<{ amountCoins?: number; diamondsAmount?: number; bankAccountId?: string }>(request);
    const amount = Math.floor(Number(body.diamondsAmount || body.amountCoins || 0));
    if (amount < 1000 || Number(user.diamonds ?? user.host_earnings_coins ?? 0) < amount) {
      return errorResponse('Insufficient host earnings for withdrawal.', 400);
    }
    const bank = await env.DB.prepare('SELECT * FROM host_bank_accounts WHERE id = ? AND user_id = ?')
      .bind(String(body.bankAccountId || ''), user.id)
      .first<Record<string, unknown>>();
    if (!bank) return errorResponse('Select a payout bank account first.', 400);
    await env.DB.prepare('UPDATE users SET diamonds = diamonds - ? WHERE id = ?')
      .bind(amount, user.id)
      .run();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const bankSnapshot = JSON.stringify({
      bankName: bank.bank_name || '',
      accountTitle: bank.account_title || '',
      accountNumber: bank.account_number || '',
      methodType: bank.method_type || 'bank',
    });
    const payoutLabel = `$${(Math.round((amount / 1000) * 100) / 100).toFixed(2)}`;
    await env.DB.prepare(
      `INSERT INTO host_withdrawals (id, user_id, bank_account_id, bank_snapshot_json, diamonds_amount, payout_label, idempotency_key, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    )
      .bind(id, user.id, String(bank.id), bankSnapshot, amount, payoutLabel, crypto.randomUUID(), now)
      .run();
    const freshUser = (await getUserById(env, user.id))!;
    return jsonResponse({
      ok: true,
      id,
      duplicate: false,
      user: await mapUserProfileAsync(env, freshUser),
      withdrawal: { id, userId: user.id, amountCoins: amount, status: 'pending', createdAt: now },
    }, 201);
  }

  if (pathname === '/api/control/host-center' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && authRes.user.role !== 'admin' && authRes.user.role !== 'manager') {
      return errorResponse('Admin access required.', 403);
    }
    const rawSettings = await getAppSetting(env, 'host_center_settings');
    const settings = rawSettings ? JSON.parse(rawSettings) : {};
    const hosts = await env.DB.prepare(
      `SELECT u.id, u.username, u.display_name, u.avatar_url, u.diamonds as host_earnings_coins, hp.status, hp.host_level, hp.salary_tier, hp.bio
       FROM users u LEFT JOIN host_profiles hp ON hp.user_id = u.id ORDER BY u.diamonds DESC LIMIT 120`
    ).all();
    const withdrawals = await env.DB.prepare(
      `SELECT w.*, u.username, u.display_name FROM host_withdrawals w JOIN users u ON u.id = w.user_id ORDER BY w.created_at DESC LIMIT 80`
    ).all();
    return jsonResponse({ settings, hosts: hosts.results || [], withdrawals: withdrawals.results || [] });
  }

  if (pathname === '/api/control/host-center/settings' && (method === 'POST' || method === 'PUT')) {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    const body = await readJsonBody<Record<string, unknown>>(request);
    await setAppSetting(env, 'host_center_settings', JSON.stringify(body));
    return jsonResponse({ ok: true, settings: body });
  }

  const hostRecPatch = matchPath(pathname, '/api/control/host-center/hosts/:userId');
  if (hostRecPatch && (method === 'POST' || method === 'PUT')) {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && authRes.user.role !== 'admin') return errorResponse('Admin access required.', 403);
    const body = await readJsonBody<Record<string, unknown>>(request);
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO host_profiles (user_id, status, host_level, salary_tier, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET status = COALESCE(excluded.status, host_profiles.status), host_level = COALESCE(excluded.host_level, host_profiles.host_level), salary_tier = COALESCE(excluded.salary_tier, host_profiles.salary_tier), updated_at = excluded.updated_at`
    )
      .bind(hostRecPatch.userId, String(body.hostStatus || body.status || 'approved'), String(body.hostLevel || 'Rising Host'), String(body.salaryTier || 'Standard'), now)
      .run();
    const target = await getUserById(env, hostRecPatch.userId);
    return jsonResponse({ ok: true, user: target ? await mapPublicUserAsync(env, target) : null });
  }

  const wReview = matchPath(pathname, '/api/control/host-center/withdrawals/:id/review');
  if (wReview && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && authRes.user.role !== 'admin') return errorResponse('Admin access required.', 403);
    const body = await readJsonBody<{ status?: 'approved' | 'rejected' | 'paid'; adminNote?: string }>(request);
    const w = await env.DB.prepare('SELECT * FROM host_withdrawals WHERE id = ?').bind(wReview.id).first<Record<string, unknown>>();
    if (!w) return errorResponse('Withdrawal not found.', 404);
    const nextStatus = body.status || 'approved';
    if (nextStatus === 'rejected' && w.status === 'pending') {
      await env.DB.prepare('UPDATE users SET diamonds = diamonds + ? WHERE id = ?')
        .bind(Number(w.diamonds_amount ?? w.amount_coins ?? 0), String(w.user_id))
        .run();
    }
    await env.DB.prepare(
      'UPDATE host_withdrawals SET status = ?, admin_note = ?, reviewed_by_id = ?, reviewed_by_name = ?, reviewed_at = ? WHERE id = ?'
    )
      .bind(nextStatus, String(body.adminNote || ''), authRes.user.id, authRes.user.display_name, new Date().toISOString(), wReview.id)
      .run();
    return jsonResponse({ ok: true });
  }

  // Rankings
  if (pathname === '/api/rankings' && method === 'GET') {
    const byCoinsRows = await env.DB.prepare('SELECT * FROM users ORDER BY coins DESC, xp DESC LIMIT 25').all<Record<string, unknown>>();
    const byGiftsRows = await env.DB.prepare('SELECT * FROM users ORDER BY gifts_received_value DESC, coins DESC LIMIT 25').all<Record<string, unknown>>();
    const byWinsRows = await env.DB.prepare('SELECT * FROM users ORDER BY wins DESC, xp DESC LIMIT 25').all<Record<string, unknown>>();
    const recentGifts = await env.DB.prepare(
      `SELECT gt.id, s.display_name as senderName, r.display_name as receiverName, gt.gift_name as giftName, gt.coin_cost as coinCost, gt.created_at as createdAt
       FROM gift_transactions gt JOIN users s ON s.id = gt.sender_id JOIN users r ON r.id = gt.receiver_id
       ORDER BY gt.created_at DESC LIMIT 15`
    ).all();

    return jsonResponse({
      byCoins: await Promise.all((byCoinsRows.results || []).map((r) => mapPublicUserAsync(env, r as never))),
      byGifts: await Promise.all((byGiftsRows.results || []).map((r) => mapPublicUserAsync(env, r as never))),
      byWins: await Promise.all((byWinsRows.results || []).map((r) => mapPublicUserAsync(env, r as never))),
      recentGifts: recentGifts.results || [],
    });
  }

  if (pathname === '/api/rankings/gifters' && method === 'GET') {
    const u = new URL(request.url);
    const period = u.searchParams.get('period') || 'day';
    const ms = period === 'month' ? 30 * 86400_000 : period === 'week' ? 7 * 86400_000 : 86400_000;
    const cutoff = new Date(Date.now() - ms).toISOString();
    const rows = await env.DB.prepare(
      `SELECT g.sender_id, SUM(g.coin_cost) AS total_coins, COUNT(*) AS gift_count,
              u.username, u.display_name, u.avatar_url, u.vip_tier, f.name AS family_name, f.tag AS family_tag
       FROM gift_transactions g
       JOIN users u ON u.id = g.sender_id
       LEFT JOIN family_members fm ON fm.user_id = g.sender_id
       LEFT JOIN families f ON f.id = fm.family_id
       WHERE g.created_at >= ?
       GROUP BY g.sender_id ORDER BY total_coins DESC LIMIT 50`
    )
      .bind(cutoff)
      .all<Record<string, unknown>>();
    return jsonResponse({
      period,
      gifters: (rows.results || []).map((r, idx) => ({
        rank: idx + 1,
        userId: r.sender_id,
        username: r.username,
        displayName: r.display_name,
        avatarUrl: r.avatar_url,
        vipTier: normalizeVipTier(r.vip_tier),
        totalCoins: Number(r.total_coins || 0),
        giftCount: Number(r.gift_count || 0),
        familyName: r.family_name || null,
        familyTag: r.family_tag || null,
      })),
    });
  }

  return null;
}
