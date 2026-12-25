import { isOwnerUser, requireAuth, resolveAuthUser } from '../auth.ts';
import { errorResponse, jsonResponse, matchPath, readJsonBody, type PagesEnv } from '../cfTypes.ts';
import {
  getUserById,
  mapPublicUserAsync,
  normalizeVipTier,
  parseJsonStringArray,
} from '../dbHelpers.ts';
import { ALLOWED_IMAGE_EXTS, detectImageExt, putR2Buffer, readUploadBytes } from '../r2.ts';

export async function handleSocialRoutes(
  request: Request,
  env: PagesEnv,
  pathname: string
): Promise<Response | null> {
  const method = request.method.toUpperCase();

  // Reports
  if (pathname === '/api/reports' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const b = await readJsonBody<{ targetUserId?: string; targetName?: string; messageId?: string; reason?: string }>(request);
    const reason = String(b.reason || '').trim().slice(0, 300);
    if (!reason) return errorResponse('Please include a reason for your report.', 400);
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO safety_reports (id, reporter_id, reporter_name, target_user_id, target_name, message_id, reason, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)`
    )
      .bind(id, user.id, user.display_name, b.targetUserId || null, String(b.targetName || 'Member').slice(0, 64), b.messageId || null, reason, new Date().toISOString())
      .run();
    return jsonResponse({ ok: true, reportId: id });
  }

  // Social Summary & Directory
  if (pathname === '/api/social/summary' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const me = authRes.user;
    const visitors = await env.DB.prepare('SELECT COUNT(DISTINCT visitor_id) AS cnt FROM user_profile_visits WHERE target_user_id = ?')
      .bind(me.id).first<{ cnt: number }>();
    const following = await env.DB.prepare('SELECT following_id FROM user_follows WHERE follower_id = ?')
      .bind(me.id).all<{ following_id: string }>();
    const followers = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM user_follows WHERE following_id = ?')
      .bind(me.id).first<{ cnt: number }>();
    const unread = await env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM direct_messages WHERE receiver_id = ? AND read_at IS NULL AND deleted_at IS NULL`
    ).bind(me.id).first<{ cnt: number }>();

    const followingIds = (following.results || []).map((r) => r.following_id);
    const friendUsers = [];
    for (const fid of followingIds) {
      const f = await getUserById(env, fid);
      if (f) friendUsers.push(await mapPublicUserAsync(env, f));
    }

    return jsonResponse({
      visitorsCount: Number(visitors?.cnt || 0),
      followingCount: followingIds.length,
      followersCount: Number(followers?.cnt || 0),
      unreadDmCount: Number(unread?.cnt || 0),
      unreadAnnouncementsCount: 0,
      friendsCount: followingIds.length,
      followingIds,
      friends: friendUsers,
    });
  }

  if (pathname === '/api/social/directory' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const me = authRes.user;
    const q = new URL(request.url).searchParams.get('q')?.trim().toLowerCase() || '';
    const rows = q
      ? await env.DB.prepare('SELECT * FROM users WHERE id != ? AND is_banned = 0 AND (LOWER(username) LIKE ? OR LOWER(display_name) LIKE ?) ORDER BY gifts_received_value DESC LIMIT 60')
          .bind(me.id, `%${q}%`, `%${q}%`).all<Record<string, unknown>>()
      : await env.DB.prepare('SELECT * FROM users WHERE id != ? AND is_banned = 0 ORDER BY gifts_received_value DESC LIMIT 60')
          .bind(me.id).all<Record<string, unknown>>();

    const followingRows = await env.DB.prepare('SELECT following_id FROM user_follows WHERE follower_id = ?').bind(me.id).all<{ following_id: string }>();
    const followingSet = new Set((followingRows.results || []).map((r) => r.following_id));
    const users = [];
    for (const r of rows.results || []) {
      const pub = await mapPublicUserAsync(env, r as never);
      users.push({
        ...pub,
        isFollowing: followingSet.has(pub.id),
        isFriend: followingSet.has(pub.id),
        isBlocked: false,
        canMessage: true,
        dmPrivacy: String(r.dm_privacy || 'everyone'),
      });
    }
    return jsonResponse({ users });
  }

  const followParams = matchPath(pathname, '/api/social/follow/:userId');
  if (followParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const me = authRes.user;
    const existing = await env.DB.prepare('SELECT 1 as ok FROM user_follows WHERE follower_id = ? AND following_id = ?')
      .bind(me.id, followParams.userId).first();
    if (existing) {
      await env.DB.prepare('DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?')
        .bind(me.id, followParams.userId).run();
      return jsonResponse({ following: false });
    }
    await env.DB.prepare('INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)')
      .bind(me.id, followParams.userId, new Date().toISOString()).run();
    return jsonResponse({ following: true });
  }

  if (pathname === '/api/social/blocks' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const rows = await env.DB.prepare(
      `SELECT ub.blocked_id as userId, ub.created_at as createdAt, u.username, u.display_name as displayName, u.avatar_url as avatarUrl
       FROM user_blocks ub JOIN users u ON u.id = ub.blocked_id WHERE ub.blocker_id = ? ORDER BY ub.created_at DESC`
    ).bind(authRes.user.id).all();
    return jsonResponse({ blocks: rows.results || [] });
  }

  const blockParams = matchPath(pathname, '/api/social/block/:userId');
  if (blockParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    await env.DB.prepare('INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)')
      .bind(authRes.user.id, blockParams.userId, new Date().toISOString()).run();
    return jsonResponse({ ok: true, blocked: true });
  }
  if (blockParams && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    await env.DB.prepare('DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?')
      .bind(authRes.user.id, blockParams.userId).run();
    return jsonResponse({ ok: true, blocked: false });
  }

  if (pathname === '/api/social/dm-privacy' && method === 'PATCH') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ dmPrivacy?: 'everyone' | 'friends' }>(request);
    const val = b.dmPrivacy === 'friends' ? 'friends' : 'everyone';
    await env.DB.prepare('UPDATE users SET dm_privacy = ? WHERE id = ?').bind(val, authRes.user.id).run();
    return jsonResponse({ dmPrivacy: val });
  }

  if (pathname === '/api/messages/privacy' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    return jsonResponse({ dmPrivacy: authRes.user.dm_privacy || 'everyone' });
  }
  if (pathname === '/api/messages/privacy' && (method === 'PUT' || method === 'PATCH')) {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ dmPrivacy?: 'everyone' | 'friends' }>(request);
    const val = b.dmPrivacy === 'friends' ? 'friends' : 'everyone';
    await env.DB.prepare('UPDATE users SET dm_privacy = ? WHERE id = ?').bind(val, authRes.user.id).run();
    return jsonResponse({ ok: true, dmPrivacy: val });
  }

  // Direct Messages
  if (pathname === '/api/messages/inbox' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const me = authRes.user;
    const msgs = await env.DB.prepare(
      'SELECT * FROM direct_messages WHERE (sender_id = ? OR receiver_id = ?) AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 200'
    ).bind(me.id, me.id).all<Record<string, unknown>>();

    const seenPeers = new Map<string, Record<string, unknown>>();
    for (const m of msgs.results || []) {
      const peerId = m.sender_id === me.id ? String(m.receiver_id) : String(m.sender_id);
      if (!seenPeers.has(peerId)) {
        seenPeers.set(peerId, m);
      }
    }
    const threads = [];
    let totalUnread = 0;
    for (const [peerId, lastMsg] of seenPeers.entries()) {
      const peer = await getUserById(env, peerId);
      if (!peer) continue;
      const unreadRow = await env.DB.prepare(
        'SELECT COUNT(*) as cnt FROM direct_messages WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL AND deleted_at IS NULL'
      ).bind(peerId, me.id).first<{ cnt: number }>();
      const unreadCount = Number(unreadRow?.cnt || 0);
      totalUnread += unreadCount;
      threads.push({
        peer: await mapPublicUserAsync(env, peer),
        lastMessage: {
          id: lastMsg.id,
          senderId: lastMsg.sender_id,
          receiverId: lastMsg.receiver_id,
          messageType: lastMsg.message_type || 'text',
          text: lastMsg.text || '',
          mediaUrl: lastMsg.media_url || null,
          createdAt: lastMsg.created_at,
        },
        unreadCount,
      });
    }
    const annRow = await env.DB.prepare('SELECT * FROM global_announcements ORDER BY is_pinned DESC, created_at DESC LIMIT 1').first<Record<string, unknown>>();
    return jsonResponse({
      threads,
      conversations: threads,
      notifications: [],
      unreadCount: totalUnread,
      unreadAnnouncementsCount: 0,
      dmPrivacy: me.dm_privacy || 'everyone',
      latestAnnouncement: annRow || null,
      supportPeer: null,
    });
  }

  if ((pathname === '/api/messages/media-upload' || pathname === '/api/messages/media') && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const kindHeader = request.headers.get('x-media-kind') || 'image';
    const { filename, mimeType, bytes } = await readUploadBytes(request, `${kindHeader}.bin`);
    if (bytes.length === 0 || bytes.length > 20 * 1024 * 1024) return errorResponse('File must be under 20 MB.', 400);
    const up = await putR2Buffer(env, 'rooms', 'dm-media', filename, bytes, mimeType || 'application/octet-stream');
    return jsonResponse({
      filename,
      url: up.url,
      mediaUrl: up.url,
      mimeType: mimeType || 'application/octet-stream',
      mediaMime: mimeType || 'application/octet-stream',
      sizeBytes: bytes.length,
      mediaSize: bytes.length,
      kind: kindHeader,
    }, 201);
  }

  const dmMsgDel = matchPath(pathname, '/api/messages/message/:messageId');
  if (dmMsgDel && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const deletedAt = new Date().toISOString();
    await env.DB.prepare('UPDATE direct_messages SET deleted_at = ? WHERE id = ? AND sender_id = ?')
      .bind(deletedAt, dmMsgDel.messageId, authRes.user.id)
      .run();
    return jsonResponse({ ok: true, messageId: dmMsgDel.messageId, deletedAt });
  }

  const dmThreadParams = matchPath(pathname, '/api/messages/thread/:peerId') || matchPath(pathname, '/api/messages/:peerId');
  if (dmThreadParams && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const me = authRes.user;
    const peer = await getUserById(env, dmThreadParams.peerId);
    if (!peer) return errorResponse('Member not found.', 404);
    const rows = await env.DB.prepare(
      `SELECT * FROM direct_messages
       WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)) AND deleted_at IS NULL
       ORDER BY created_at ASC LIMIT 120`
    ).bind(me.id, peer.id, peer.id, me.id).all<Record<string, unknown>>();
    await env.DB.prepare('UPDATE direct_messages SET read_at = ? WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL')
      .bind(new Date().toISOString(), peer.id, me.id)
      .run();
    return jsonResponse({
      peer: await mapPublicUserAsync(env, peer),
      dmState: { allowed: true, reason: null, peerPrivacy: peer.dm_privacy || 'everyone', isBlockedByMe: false, isBlockedByPeer: false, isFollowing: false, isFollower: false },
      messages: (rows.results || []).map((r) => ({
        id: r.id,
        senderId: r.sender_id,
        receiverId: r.receiver_id,
        messageType: r.message_type || 'text',
        text: r.text || '',
        mediaUrl: r.media_url || null,
        mediaMime: r.media_mime || null,
        mediaSize: r.media_size || null,
        stickerId: r.sticker_id || null,
        durationSec: r.duration_sec || null,
        replyToId: r.reply_to_id || null,
        replyPreviewText: r.reply_preview_text || null,
        createdAt: r.created_at,
        readAt: r.read_at || null,
      })),
    });
  }

  if (dmThreadParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const me = authRes.user;
    const peer = await getUserById(env, dmThreadParams.peerId);
    if (!peer) return errorResponse('Recipient not found.', 404);
    const b = await readJsonBody<Record<string, unknown>>(request);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO direct_messages (id, sender_id, receiver_id, message_type, text, media_url, media_mime, media_size, sticker_id, duration_sec, reply_to_id, reply_preview_text, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        me.id,
        peer.id,
        String(b.messageType || 'text'),
        String(b.text || '').slice(0, 1200),
        b.mediaUrl ? String(b.mediaUrl) : null,
        b.mediaMime ? String(b.mediaMime) : null,
        b.mediaSize ? Number(b.mediaSize) : null,
        b.stickerId ? String(b.stickerId) : null,
        b.durationSec ? Number(b.durationSec) : null,
        b.replyToId ? String(b.replyToId) : null,
        b.replyPreviewText ? String(b.replyPreviewText).slice(0, 160) : null,
        now
      )
      .run();
    return jsonResponse({
      message: {
        id,
        senderId: me.id,
        receiverId: peer.id,
        messageType: String(b.messageType || 'text'),
        text: String(b.text || '').slice(0, 1200),
        mediaUrl: b.mediaUrl || null,
        mediaMime: b.mediaMime || null,
        stickerId: b.stickerId || null,
        durationSec: b.durationSec || null,
        createdAt: now,
      },
    }, 201);
  }

  if (dmThreadParams && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const now = new Date().toISOString();
    await env.DB.prepare('UPDATE direct_messages SET deleted_at = ? WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))')
      .bind(now, authRes.user.id, dmThreadParams.peerId, dmThreadParams.peerId, authRes.user.id)
      .run();
    return jsonResponse({ ok: true });
  }

  const dmRead = matchPath(pathname, '/api/messages/:peerId/read');
  if (dmRead && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    await env.DB.prepare('UPDATE direct_messages SET read_at = ? WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL')
      .bind(new Date().toISOString(), dmRead.peerId, authRes.user.id)
      .run();
    return jsonResponse({ ok: true });
  }

  const dmDel = matchPath(pathname, '/api/messages/:peerId/:messageId');
  if (dmDel && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    await env.DB.prepare('UPDATE direct_messages SET deleted_at = ? WHERE id = ? AND sender_id = ?')
      .bind(new Date().toISOString(), dmDel.messageId, authRes.user.id)
      .run();
    return jsonResponse({ ok: true });
  }

  if (pathname === '/api/admin/safety/reports' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && authRes.user.role !== 'admin') return errorResponse('Admin access required.', 403);
    const rows = await env.DB.prepare('SELECT * FROM safety_reports ORDER BY created_at DESC LIMIT 80').all();
    return jsonResponse({ reports: rows.results || [] });
  }
  const safetyPatch = matchPath(pathname, '/api/admin/safety/reports/:id');
  if (safetyPatch && method === 'PATCH') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && authRes.user.role !== 'admin') return errorResponse('Admin access required.', 403);
    const b = await readJsonBody<{ status?: string }>(request);
    await env.DB.prepare('UPDATE safety_reports SET status = ? WHERE id = ?')
      .bind(String(b.status || 'resolved'), safetyPatch.id).run();
    return jsonResponse({ ok: true, status: b.status || 'resolved' });
  }

  // Announcements
  if (pathname === '/api/announcements' && method === 'GET') {
    const rows = await env.DB.prepare('SELECT * FROM global_announcements ORDER BY is_pinned DESC, created_at DESC LIMIT 40').all();
    return jsonResponse({ announcements: rows.results || [], unreadCount: 0 });
  }
  if ((pathname === '/api/announcements/read' || pathname === '/api/announcements/read-all') && method === 'POST') {
    return jsonResponse({ ok: true });
  }
  if (pathname === '/api/announcements' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && authRes.user.role !== 'admin') return errorResponse('Admin access required.', 403);
    const b = await readJsonBody<{ title?: string; text?: string; isPinned?: boolean }>(request);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO global_announcements (id, sender_id, sender_name, sender_role, sender_avatar_url, title, text, is_pinned, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, authRes.user.id, authRes.user.display_name, authRes.user.role, authRes.user.avatar_url, String(b.title || 'Announcement').slice(0, 80), String(b.text || '').slice(0, 1000), b.isPinned ? 1 : 0, now)
      .run();
    return jsonResponse({ ok: true, id }, 201);
  }
  const annDel = matchPath(pathname, '/api/announcements/:id');
  if (annDel && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env)) return errorResponse('Owner access required.', 403);
    await env.DB.prepare('DELETE FROM global_announcements WHERE id = ?').bind(annDel.id).run();
    return jsonResponse({ ok: true });
  }

  // Moments
  if (pathname === '/api/moments/upload' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { filename, mimeType, bytes } = await readUploadBytes(request, 'moment.jpg');
    const ext = detectImageExt(filename, mimeType);
    if (!ext || bytes.length === 0 || bytes.length > 8 * 1024 * 1024) return errorResponse('Invalid photo.', 400);
    const up = await putR2Buffer(env, 'rooms', 'moments', `moment${ext}`, bytes, ALLOWED_IMAGE_EXTS[ext] || 'image/jpeg');
    return jsonResponse({ imageUrl: up.url });
  }

  if (pathname === '/api/moments' && method === 'GET') {
    const caller = await resolveAuthUser(request, env);
    const rows = await env.DB.prepare(
      `SELECT mp.*, u.username, u.display_name, u.avatar_url, u.role, u.vip_tier
       FROM moment_posts mp JOIN users u ON u.id = mp.user_id ORDER BY mp.created_at DESC LIMIT 60`
    ).all<Record<string, unknown>>();
    const posts = [];
    for (const r of rows.results || []) {
      const likes = await env.DB.prepare('SELECT COUNT(*) as cnt FROM moment_likes WHERE post_id = ?').bind(String(r.id)).first<{ cnt: number }>();
      const comments = await env.DB.prepare('SELECT COUNT(*) as cnt FROM moment_comments WHERE post_id = ?').bind(String(r.id)).first<{ cnt: number }>();
      const liked = caller
        ? Boolean(await env.DB.prepare('SELECT 1 FROM moment_likes WHERE post_id = ? AND user_id = ?').bind(String(r.id), caller.id).first())
        : false;
      posts.push({
        id: r.id,
        userId: r.user_id,
        username: r.username,
        displayName: r.display_name,
        avatarUrl: r.avatar_url,
        role: r.role,
        vipTier: normalizeVipTier(r.vip_tier),
        caption: r.caption || '',
        imageUrl: r.image_url || null,
        tags: parseJsonStringArray(String(r.tags_json || '[]')),
        likesCount: Number(likes?.cnt || 0),
        commentsCount: Number(comments?.cnt || 0),
        isLiked: liked,
        createdAt: r.created_at,
      });
    }
    return jsonResponse({ posts });
  }

  if (pathname === '/api/moments' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ caption?: string; imageUrl?: string; tags?: string[] }>(request);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.prepare(
      'INSERT INTO moments (id, user_id, caption, image_url, likes_count, created_at) VALUES (?, ?, ?, ?, 0, ?)'
    )
      .bind(id, authRes.user.id, String(b.caption || '').slice(0, 600), b.imageUrl || null, now)
      .run();
    return jsonResponse({ ok: true, id }, 201);
  }

  const mLike = matchPath(pathname, '/api/moments/:id/like');
  if (mLike && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const ex = await env.DB.prepare('SELECT 1 FROM moment_likes WHERE moment_id = ? AND user_id = ?').bind(mLike.id, authRes.user.id).first();
    if (ex) {
      await env.DB.prepare('DELETE FROM moment_likes WHERE moment_id = ? AND user_id = ?').bind(mLike.id, authRes.user.id).run();
      await env.DB.prepare('UPDATE moments SET likes_count = MAX(0, likes_count - 1) WHERE id = ?').bind(mLike.id).run();
      return jsonResponse({ liked: false });
    }
    await env.DB.prepare('INSERT INTO moment_likes (moment_id, user_id, created_at) VALUES (?, ?, ?)')
      .bind(mLike.id, authRes.user.id, new Date().toISOString()).run();
    await env.DB.prepare('UPDATE moments SET likes_count = likes_count + 1 WHERE id = ?').bind(mLike.id).run();
    return jsonResponse({ liked: true });
  }

  const mComments = matchPath(pathname, '/api/moments/:id/comments');
  if (mComments && method === 'GET') {
    const rows = await env.DB.prepare(
      `SELECT mc.id, mc.moment_id as postId, mc.user_id as userId, mc.text, mc.created_at as createdAt, u.username, u.display_name as displayName, u.avatar_url as avatarUrl
       FROM moment_comments mc JOIN users u ON u.id = mc.user_id WHERE mc.moment_id = ? ORDER BY mc.created_at ASC LIMIT 80`
    ).bind(mComments.id).all();
    return jsonResponse({ comments: rows.results || [] });
  }
  if (mComments && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ text?: string }>(request);
    const id = crypto.randomUUID();
    await env.DB.prepare('INSERT INTO moment_comments (id, moment_id, user_id, text, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(id, mComments.id, authRes.user.id, String(b.text || '').slice(0, 400), new Date().toISOString()).run();
    return jsonResponse({ ok: true, id }, 201);
  }

  const mDel = matchPath(pathname, '/api/moments/:id');
  if (mDel && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    await env.DB.prepare('DELETE FROM moments WHERE id = ? AND user_id = ?').bind(mDel.id, authRes.user.id).run();
    return jsonResponse({ ok: true });
  }

  // Home Banners (Stored in D1 + R2 'royal-jutt-rooms')
  if (pathname === '/api/banners/upload' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && authRes.user.role !== 'admin') return errorResponse('Admin access required.', 403);
    const { filename, mimeType, bytes } = await readUploadBytes(request, 'banner.jpg');
    const ext = detectImageExt(filename, mimeType) || '.jpg';
    const up = await putR2Buffer(env, 'rooms', 'banners', `banner${ext}`, bytes, ALLOWED_IMAGE_EXTS[ext] || 'image/jpeg');
    return jsonResponse({ imageUrl: up.url }, 201);
  }

  if (pathname === '/api/banners' && method === 'GET') {
    const rows = await env.DB.prepare('SELECT * FROM home_banners ORDER BY sort_order ASC, created_at DESC LIMIT 30').all<Record<string, unknown>>();
    return jsonResponse({
      banners: (rows.results || []).map((r) => ({
        id: String(r.id),
        title: String(r.title),
        subtitle: String(r.subtitle || ''),
        imageUrl: r.image_url ? String(r.image_url) : null,
        showTextOverlay: Boolean(r.show_text_overlay),
        targetTab: (r.target_tab as string) || 'none',
        enabled: Boolean(r.enabled ?? 1),
        sortOrder: Number(r.sort_order || 0),
        createdBy: String(r.created_by || ''),
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      })),
    });
  }

  if (pathname === '/api/banners' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && authRes.user.role !== 'admin') return errorResponse('Admin access required.', 403);
    const b = await readJsonBody<Record<string, unknown>>(request);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO home_banners (id, image_url, title, subtitle, show_text_overlay, target_tab, sort_order, enabled, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, String(b.imageUrl || ''), String(b.title || 'Event').slice(0, 80), String(b.subtitle || '').slice(0, 140), b.showTextOverlay ? 1 : 0, String(b.targetTab || 'none'), Math.floor(Number(b.sortOrder ?? b.order ?? 0)), b.enabled === false || b.isActive === false ? 0 : 1, authRes.user.display_name, now, now)
      .run();
    return jsonResponse({ ok: true, id }, 201);
  }

  const bannerPatch = matchPath(pathname, '/api/banners/:id');
  if (bannerPatch && method === 'PATCH') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && authRes.user.role !== 'admin') return errorResponse('Admin access required.', 403);
    const b = await readJsonBody<Record<string, unknown>>(request);
    const row = await env.DB.prepare('SELECT * FROM home_banners WHERE id = ?').bind(bannerPatch.id).first<Record<string, unknown>>();
    if (!row) return errorResponse('Banner not found.', 404);
    await env.DB.prepare(
      `UPDATE home_banners SET title = ?, subtitle = ?, image_url = ?, show_text_overlay = ?, target_tab = ?, enabled = ?, sort_order = ?, updated_at = ? WHERE id = ?`
    )
      .bind(
        b.title !== undefined ? String(b.title) : row.title,
        b.subtitle !== undefined ? String(b.subtitle) : row.subtitle,
        b.imageUrl !== undefined ? String(b.imageUrl || '') : row.image_url,
        b.showTextOverlay !== undefined ? (b.showTextOverlay ? 1 : 0) : row.show_text_overlay,
        b.targetTab !== undefined ? String(b.targetTab) : row.target_tab,
        b.enabled !== undefined ? (b.enabled ? 1 : 0) : b.isActive !== undefined ? (b.isActive ? 1 : 0) : row.enabled,
        b.sortOrder !== undefined ? Math.floor(Number(b.sortOrder)) : row.sort_order,
        new Date().toISOString(),
        bannerPatch.id
      )
      .run();
    return jsonResponse({ ok: true });
  }
  if (bannerPatch && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    if (!isOwnerUser(authRes.user, env) && authRes.user.role !== 'admin') return errorResponse('Admin access required.', 403);
    await env.DB.prepare('DELETE FROM home_banners WHERE id = ?').bind(bannerPatch.id).run();
    return jsonResponse({ ok: true });
  }

  // Families, Invites & Chat Messages
  if (pathname === '/api/families' && method === 'GET') {
    const caller = await resolveAuthUser(request, env);
    let myFamilyId: string | null = null;
    let myRole: string | null = null;
    if (caller) {
      const m = await env.DB.prepare('SELECT family_id, role FROM family_members WHERE user_id = ?').bind(caller.id).first<{ family_id: string; role: string }>();
      if (m) { myFamilyId = m.family_id; myRole = m.role; }
    }
    const rows = await env.DB.prepare('SELECT * FROM families ORDER BY created_at DESC LIMIT 60').all<Record<string, unknown>>();
    const families = [];
    for (const f of rows.results || []) {
      const memCnt = await env.DB.prepare('SELECT COUNT(*) as cnt FROM family_members WHERE family_id = ?').bind(String(f.id)).first<{ cnt: number }>();
      families.push({
        id: f.id,
        name: f.name,
        tag: f.tag,
        description: f.description,
        emblem: f.emblem,
        ownerId: f.owner_id,
        ownerName: f.owner_name,
        memberCount: Number(memCnt?.cnt || 1),
        totalCoins: 0,
        createdAt: f.created_at,
      });
    }
    return jsonResponse({ families, myFamilyId, myRole });
  }

  if (pathname === '/api/families' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const b = await readJsonBody<{ name?: string; tag?: string; description?: string; emblem?: string }>(request);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.prepare('INSERT INTO families (id, name, tag, description, emblem, owner_id, owner_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, String(b.name || 'Royal Family').slice(0, 40), String(b.tag || 'RJ').toUpperCase().slice(0, 6), String(b.description || '').slice(0, 180), String(b.emblem || 'crown'), user.id, user.display_name, now).run();
    await env.DB.prepare("INSERT OR REPLACE INTO family_members (family_id, user_id, role, joined_at) VALUES (?, ?, 'owner', ?)")
      .bind(id, user.id, now).run();
    return jsonResponse({ ok: true, id }, 201);
  }

  if (pathname === '/api/families/invites' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const rows = await env.DB.prepare("SELECT * FROM family_invites WHERE target_user_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 30")
      .bind(authRes.user.id).all<Record<string, unknown>>();
    return jsonResponse({
      invites: (rows.results || []).map((r) => ({
        id: r.id,
        familyId: r.family_id,
        familyName: r.family_name,
        familyTag: r.family_tag,
        familyEmblem: r.family_emblem,
        inviterId: r.inviter_id,
        inviterName: r.inviter_name,
        targetUserId: r.target_user_id,
        status: r.status,
        createdAt: r.created_at,
      })),
    });
  }

  const famInviteRespond = matchPath(pathname, '/api/families/invites/:inviteId/respond');
  if (famInviteRespond && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ accept?: boolean }>(request);
    const inv = await env.DB.prepare('SELECT * FROM family_invites WHERE id = ? AND target_user_id = ?')
      .bind(famInviteRespond.inviteId, authRes.user.id).first<Record<string, unknown>>();
    if (!inv) return errorResponse('Invitation not found.', 404);
    const status = b.accept ? 'accepted' : 'declined';
    await env.DB.prepare('UPDATE family_invites SET status = ? WHERE id = ?').bind(status, famInviteRespond.inviteId).run();
    if (b.accept) {
      await env.DB.prepare("INSERT OR REPLACE INTO family_members (family_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)")
        .bind(String(inv.family_id), authRes.user.id, new Date().toISOString()).run();
    }
    return jsonResponse({ ok: true, status });
  }

  const famJoin = matchPath(pathname, '/api/families/:id/join');
  if (famJoin && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    await env.DB.prepare("INSERT OR REPLACE INTO family_members (family_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)")
      .bind(famJoin.id, authRes.user.id, new Date().toISOString()).run();
    return jsonResponse({ ok: true });
  }

  const famLeave = matchPath(pathname, '/api/families/:id/leave');
  if (famLeave && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    await env.DB.prepare('DELETE FROM family_members WHERE family_id = ? AND user_id = ?').bind(famLeave.id, authRes.user.id).run();
    return jsonResponse({ ok: true });
  }

  const famMembers = matchPath(pathname, '/api/families/:id/members');
  if (famMembers && method === 'GET') {
    const fam = await env.DB.prepare('SELECT * FROM families WHERE id = ?').bind(famMembers.id).first<Record<string, unknown>>();
    const rows = await env.DB.prepare(
      `SELECT fm.user_id, fm.role, fm.joined_at, u.username, u.display_name, u.avatar_url, u.vip_tier
       FROM family_members fm JOIN users u ON u.id = fm.user_id WHERE fm.family_id = ? ORDER BY fm.joined_at ASC`
    ).bind(famMembers.id).all<Record<string, unknown>>();
    return jsonResponse({
      family: fam,
      members: (rows.results || []).map((r) => ({
        userId: r.user_id,
        username: r.username,
        displayName: r.display_name,
        avatarUrl: r.avatar_url,
        vipTier: normalizeVipTier(r.vip_tier),
        role: r.role,
        coins: 0,
        joinedAt: r.joined_at,
      })),
    });
  }

  const famInvitePost = matchPath(pathname, '/api/families/:id/invite');
  if (famInvitePost && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ targetUserId?: string }>(request);
    const fam = await env.DB.prepare('SELECT * FROM families WHERE id = ?').bind(famInvitePost.id).first<Record<string, unknown>>();
    if (!fam || !b.targetUserId) return errorResponse('Family or user not found.', 404);
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO family_invites (id, family_id, family_name, family_tag, family_emblem, inviter_id, inviter_name, target_user_id, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    )
      .bind(id, fam.id, fam.name, fam.tag, fam.emblem, authRes.user.id, authRes.user.display_name, b.targetUserId, new Date().toISOString()).run();
    return jsonResponse({ ok: true, id }, 201);
  }

  const famMsgs = matchPath(pathname, '/api/families/:id/messages');
  if (famMsgs && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const rows = await env.DB.prepare('SELECT * FROM family_messages WHERE family_id = ? ORDER BY created_at DESC LIMIT 80')
      .bind(famMsgs.id).all<Record<string, unknown>>();
    return jsonResponse({
      messages: (rows.results || []).reverse().map((r) => ({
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
  }
  if (famMsgs && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const me = authRes.user;
    const b = await readJsonBody<Record<string, unknown>>(request);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO family_messages (id, family_id, sender_id, sender_name, sender_avatar_url, sender_role, message_type, text, media_url, media_mime, media_size, sticker_id, duration_sec, created_at)
       VALUES (?, ?, ?, ?, ?, 'member', ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, famMsgs.id, me.id, me.display_name, me.avatar_url, String(b.messageType || 'text'), String(b.text || '').slice(0, 1000), b.mediaUrl || null, b.mediaMime || null, b.mediaSize || null, b.stickerId || null, b.durationSec || null, now).run();
    return jsonResponse({ message: { id, familyId: famMsgs.id, senderId: me.id, senderName: me.display_name, senderAvatarUrl: me.avatar_url, senderRole: 'member', ...b, createdAt: now } }, 201);
  }

  const famMsgDel = matchPath(pathname, '/api/families/:id/messages/:msgId');
  if (famMsgDel && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    await env.DB.prepare('DELETE FROM family_messages WHERE id = ? AND family_id = ? AND sender_id = ?')
      .bind(famMsgDel.msgId, famMsgDel.id, authRes.user.id).run();
    return jsonResponse({ ok: true });
  }

  // Bonds (CP / Bestie / Sworn)
  if (pathname === '/api/bonds' && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const rows = await env.DB.prepare('SELECT * FROM relationship_bonds WHERE user_a_id = ? OR user_b_id = ? ORDER BY created_at DESC')
      .bind(authRes.user.id, authRes.user.id).all<Record<string, unknown>>();
    const bonds = [];
    for (const r of rows.results || []) {
      const partnerId = r.user_a_id === authRes.user.id ? String(r.user_b_id) : String(r.user_a_id);
      const partner = await getUserById(env, partnerId);
      if (partner) bonds.push({ ...r, partner: await mapPublicUserAsync(env, partner) });
    }
    return jsonResponse({ bonds });
  }
  if (pathname === '/api/bonds' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ targetUserId?: string; bondType?: string }>(request);
    if (!b.targetUserId) return errorResponse('Select a partner.', 400);
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO relationship_bonds (id, user_a_id, user_b_id, bond_type, xp, level, claimed_milestone, created_at) VALUES (?, ?, ?, ?, 100, 1, 0, ?)")
      .bind(id, authRes.user.id, b.targetUserId, b.bondType || 'bestie', new Date().toISOString()).run();
    return jsonResponse({ ok: true, id }, 201);
  }
  const bondDel = matchPath(pathname, '/api/bonds/:id');
  if (bondDel && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    await env.DB.prepare('DELETE FROM relationship_bonds WHERE id = ? AND (user_a_id = ? OR user_b_id = ?)')
      .bind(bondDel.id, authRes.user.id, authRes.user.id).run();
    return jsonResponse({ ok: true });
  }

  return null;
}
