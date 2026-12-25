import { hashPassword, isOwnerUser, requireAuth, resolveAuthUser, verifyPassword, type DbUserRow } from '../auth.ts';
import { errorResponse, jsonResponse, matchPath, readJsonBody, type PagesEnv } from '../cfTypes.ts';
import {
  awardUserCoins,
  canEditRoomSettings,
  formatDbRoomSummary,
  generateUniqueRoomNumber,
  getResolvedGiftCatalog,
  getUserById,
  hasPermission,
  logAdminAction,
  mapPublicUserAsync,
  mapUserProfileAsync,
  normalizeRoomChatPermission,
  normalizeRoomMicPermission,
  normalizeRoomMode,
  normalizeRoomThemeId,
  parseJsonStringArray,
  parseRoomEntryPolicy,
  type DbRoomRow,
} from '../dbHelpers.ts';
import { ALLOWED_IMAGE_EXTS, detectImageExt, putR2Buffer, readUploadBytes } from '../r2.ts';
import { MUSIC_TRACKS, type RoomMember, type RoomMessage, type RoomMusicState, type RoomPkBattleState } from '../../../src/shared/types.ts';

interface LiveStateRow {
  room_id: string;
  seats_json: string;
  music_json: string;
  video_json: string | null;
  active_game: string;
  speaker_count: number;
  member_count: number;
  updated_at: string;
}

async function getRoomMessages(env: PagesEnv, roomId: string): Promise<RoomMessage[]> {
  const rows = await env.DB.prepare(
    'SELECT * FROM room_messages WHERE room_id = ? ORDER BY created_at DESC LIMIT 50'
  )
    .bind(roomId)
    .all<Record<string, unknown>>();
  return (rows.results || []).reverse().map((r) => ({
    id: String(r.id),
    userId: String(r.sender_id ?? r.user_id ?? ''),
    displayName: String(r.sender_name ?? r.display_name ?? 'Member'),
    avatarUrl: String(r.sender_avatar_url ?? r.avatar_url ?? ''),
    bubbleTheme: String(r.bubble_id ?? r.equipped_bubble ?? 'none'),
    senderIdLevel: Number(r.chat_id_level || 1),
    text: String(r.text || ''),
    type:
      r.message_type === 'gift' || r.type === 'gift'
        ? 'gift'
        : r.message_type === 'system' || r.type === 'system'
          ? 'system'
          : 'chat',
    createdAt: String(r.created_at),
  }));
}

async function buildLiveRoomPayload(env: PagesEnv, room: DbRoomRow) {
  const live = await env.DB.prepare('SELECT * FROM room_live_state WHERE room_id = ?')
    .bind(room.id)
    .first<LiveStateRow>();
  let members: RoomMember[] = [];
  let lockedSeats: number[] = [];
  let stageLocked = false;
  let music: RoomMusicState = {
    trackId: MUSIC_TRACKS[0].id,
    customTitle: null,
    customUrl: null,
    youtubeVideoId: null,
    isPlaying: false,
    positionSec: 0,
    updatedAt: Date.now(),
    controllerName: room.host_name,
  };
  let game: unknown = { type: 'none' as const };
  if (live) {
    try {
      const parsed = JSON.parse(live.seats_json || '[]') as
        | RoomMember[]
        | { members?: RoomMember[]; lockedSeats?: number[]; stageLocked?: boolean };
      const cutoff = Date.now() - 15 * 60 * 1000;
      const rawMembers = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.members)
          ? parsed.members
          : [];
      members = rawMembers.filter(
        (m) => ((m as RoomMember & { joinedAt?: number }).joinedAt || Date.now()) >= cutoff
      );
      if (!Array.isArray(parsed)) {
        if (Array.isArray(parsed?.lockedSeats)) lockedSeats = parsed.lockedSeats;
        stageLocked = Boolean(parsed?.stageLocked);
      }
    } catch {}
    try {
      music = { ...music, ...(JSON.parse(live.music_json || '{}') as Partial<RoomMusicState>) };
    } catch {}
    try {
      if (live.active_game && live.active_game !== 'none') {
        game = live.active_game.startsWith('{')
          ? JSON.parse(live.active_game)
          : { type: live.active_game };
      }
    } catch {}
  }

  const msgs = await getRoomMessages(env, room.id);
  if (msgs.length === 0) {
    msgs.push({
      id: `sys-${room.id}`,
      userId: 'system',
      displayName: 'ROYAL JUTT',
      avatarUrl: '/src/assets/images/royal_jutt_crest_1797175834249.jpg',
      text: `Welcome to ${room.name} (ID:${room.room_number || '10251974'}). Claim a mic seat to speak or play music & games together.`,
      type: 'system',
      createdAt: room.created_at,
    });
  }

  const bagsRes = await env.DB.prepare('SELECT * FROM room_lucky_bags WHERE room_id = ? ORDER BY created_at DESC LIMIT 20')
    .bind(room.id)
    .all<Record<string, unknown>>();
  const luckyBags = (bagsRes.results || []).map((b) => {
    const rawClaims = b.claims_json ?? b.claimed_user_ids_json ?? '[]';
    let claimedUserIds: string[] = [];
    try {
      const parsed = JSON.parse(String(rawClaims));
      if (Array.isArray(parsed)) {
        claimedUserIds = parsed.map((c) => (typeof c === 'string' ? c : String((c as { userId?: string }).userId || ''))).filter(Boolean);
      }
    } catch {}
    return {
      id: String(b.id),
      roomId: String(b.room_id),
      creatorId: String(b.creator_id),
      creatorName: String(b.creator_name),
      totalCoins: Number(b.total_coins || 0),
      remainingCoins: Number(b.remaining_coins || 0),
      totalClaims: Number(b.total_slots ?? b.total_claims ?? 0),
      claimedUserIds,
      expiresAt: String(b.expires_at),
      createdAt: String(b.created_at),
    };
  });

  const pkRow = await env.DB.prepare('SELECT * FROM room_pk_battles WHERE room_id = ? ORDER BY started_at DESC LIMIT 1')
    .bind(room.id)
    .first<Record<string, unknown>>();
  let pkBattle: RoomPkBattleState | null = null;
  if (pkRow) {
    pkBattle = {
      id: String(pkRow.id),
      roomId: String(pkRow.room_id),
      status: String(pkRow.status) === 'finished' ? 'finished' : 'active',
      title: String(pkRow.title || 'Royal PK Battle'),
      durationSec: Number(pkRow.duration_sec || 180),
      startedAt: Number(pkRow.started_at || Date.now()),
      endsAt: Number(pkRow.ends_at || Date.now()),
      winnerSide: (pkRow.winner_side as RoomPkBattleState['winnerSide']) || null,
      left: JSON.parse(String(pkRow.left_json || '{}')),
      right: JSON.parse(String(pkRow.right_json || '{}')),
      startedById: room.host_id,
      startedByName: room.host_name,
    };
  }

  return {
    type: 'room:state' as const,
    roomId: room.id,
    roomNumber: room.room_number || '10251974',
    roomName: room.name,
    roomTopic: room.topic,
    announcement: room.announcement || "Welcome everyone! Let's chat and have fun together.",
    roomMode: normalizeRoomMode(room.room_mode),
    chatPermission: normalizeRoomChatPermission(room.chat_permission),
    micPermission: normalizeRoomMicPermission(room.mic_permission),
    superMicEnabled: Boolean(room.super_mic_enabled),
    roomAdminIds: parseJsonStringArray(room.room_admins_json),
    blacklistIds: parseJsonStringArray(room.blacklist_json),
    maxSeats: Number(room.max_seats || 8),
    roomTheme: normalizeRoomThemeId(room.theme_id),
    customBgUrl: room.custom_bg_url || null,
    coverUrl: room.cover_url || null,
    stageLocked,
    lockedSeats,
    members,
    music,
    messages: msgs,
    game,
    luckyBags,
    pkBattle,
    serverNow: Date.now(),
  };
}

async function saveLiveState(
  env: PagesEnv,
  roomId: string,
  state: {
    members: RoomMember[];
    lockedSeats: number[];
    stageLocked: boolean;
    music: RoomMusicState;
    game?: unknown;
  }
) {
  const speakerCount = state.members.filter((m) => m.seatIndex !== null && !m.isMuted).length;
  const seatsPayload = JSON.stringify({
    members: state.members,
    lockedSeats: state.lockedSeats,
    stageLocked: state.stageLocked,
  });
  const activeGame =
    typeof state.game === 'string'
      ? state.game
      : state.game
        ? JSON.stringify(state.game)
        : 'none';
  await env.DB.prepare(
    `INSERT INTO room_live_state (room_id, seats_json, music_json, active_game, speaker_count, member_count, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(room_id) DO UPDATE SET
       seats_json = excluded.seats_json,
       music_json = excluded.music_json,
       active_game = excluded.active_game,
       speaker_count = excluded.speaker_count,
       member_count = excluded.member_count,
       updated_at = excluded.updated_at`
  )
    .bind(
      roomId,
      seatsPayload,
      JSON.stringify(state.music),
      activeGame,
      speakerCount,
      state.members.length,
      new Date().toISOString()
    )
    .run();
}

export async function handleRoomsRoutes(
  request: Request,
  env: PagesEnv,
  pathname: string
): Promise<Response | null> {
  const method = request.method.toUpperCase();

  // YouTube Music Search & Resolve
  if ((pathname === '/api/music/youtube/search' || pathname === '/api/youtube/search') && method === 'GET') {
    const q = new URL(request.url).searchParams.get('q')?.trim() || '';
    if (q.length < 2) return errorResponse('Enter at least 2 characters to search YouTube.', 400);
    const key = (env.YOUTUBE_API_KEY || '').trim();
    if (!key) {
      return jsonResponse({ results: [], tracks: [], notice: 'Set YOUTUBE_API_KEY in Cloudflare Pages environment to search YouTube directly, or paste any YouTube URL.' });
    }
    const ytUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=10&q=${encodeURIComponent(q)}&key=${encodeURIComponent(key)}`;
    const resp = await fetch(ytUrl);
    const data = (await resp.json()) as {
      items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string; thumbnails?: { medium?: { url?: string } } } }>;
    };
    const results = (data.items || [])
      .filter((i) => i.id?.videoId)
      .map((i) => ({
        videoId: i.id!.videoId!,
        title: i.snippet?.title || 'YouTube Track',
        channel: i.snippet?.channelTitle || 'YouTube',
        channelTitle: i.snippet?.channelTitle || 'YouTube',
        thumbnail: i.snippet?.thumbnails?.medium?.url || '',
        thumbnailUrl: i.snippet?.thumbnails?.medium?.url || '',
        durationText: 'Video',
        statistics: null,
        url: `https://www.youtube.com/watch?v=${i.id!.videoId!}`,
      }));
    return jsonResponse({ results, tracks: results });
  }

  if ((pathname === '/api/music/youtube/resolve' || pathname === '/api/youtube/resolve') && method === 'GET') {
    const urlStr = new URL(request.url).searchParams.get('url')?.trim() || '';
    const m = urlStr.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    const videoId = m?.[1] || (/^[A-Za-z0-9_-]{11}$/.test(urlStr) ? urlStr : '');
    if (!videoId) return errorResponse('Paste a valid YouTube link or 11-character video ID.', 400);
    const canonical = `https://www.youtube.com/watch?v=${videoId}`;
    let title = `YouTube Track (${videoId})`;
    let channelTitle = 'YouTube';
    try {
      const oembed = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(canonical)}&format=json`);
      if (oembed.ok) {
        const d = (await oembed.json()) as { title?: string; author_name?: string };
        if (d.title) title = d.title;
        if (d.author_name) channelTitle = d.author_name;
      }
    } catch {}
    return jsonResponse({
      videoId,
      title,
      channel: channelTitle,
      channelTitle,
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      durationText: 'Video',
      statistics: null,
      url: canonical,
    });
  }

  // List & Create Rooms
  if (pathname === '/api/rooms' && method === 'GET') {
    const rows = await env.DB.prepare('SELECT * FROM rooms ORDER BY created_at DESC').all<DbRoomRow>();
    const rooms = await Promise.all((rows.results || []).map((r) => formatDbRoomSummary(env, r)));
    return jsonResponse({ rooms });
  }

  if (pathname === '/api/rooms' && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const b = await readJsonBody<{
      name?: string;
      topic?: string;
      category?: string;
      maxSeats?: number;
      isPrivate?: boolean;
      passcode?: string;
      themeId?: string;
      roomNumber?: string;
    }>(request);

    const name = String(b.name || '').trim().slice(0, 48);
    if (name.length < 3) return errorResponse('Room name must be at least 3 characters.', 400);
    const isPrivate = Boolean(b.isPrivate);
    const passcode = String(b.passcode || '').trim();
    if (isPrivate && passcode.length < 4) return errorResponse('Private rooms require a 4+ character passcode.', 400);

    let roomNum = b.roomNumber?.trim() || (await generateUniqueRoomNumber(env));
    if (b.roomNumber?.trim()) {
      const exists = await env.DB.prepare('SELECT id FROM rooms WHERE LOWER(room_number) = LOWER(?)').bind(roomNum).first();
      if (exists) return errorResponse(`Room ID #${roomNum} is already taken.`, 409);
    }

    const roomId = `room-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const passcodeHash = isPrivate ? await hashPassword(passcode) : null;
    const maxSeats = Math.max(4, Math.min(30, Math.floor(Number(b.maxSeats || 8))));
    const themeId = normalizeRoomThemeId(b.themeId);
    const topic = String(b.topic || 'Open voice, music & games').trim().slice(0, 120);
    const category = ['Voice & Music', 'Gaming', 'VIP Lounge'].includes(String(b.category)) ? String(b.category) : 'Voice & Music';

    await env.DB.prepare(
      `INSERT INTO rooms (id, room_number, name, topic, category, host_id, host_name, is_private, passcode_hash, max_seats, theme_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(roomId, roomNum, name, topic, category, user.id, user.display_name, isPrivate ? 1 : 0, passcodeHash, maxSeats, themeId, now)
      .run();

    const row = (await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(roomId).first<DbRoomRow>())!;
    return jsonResponse({ room: await formatDbRoomSummary(env, row) }, 201);
  }

  const lookupParams = matchPath(pathname, '/api/rooms/lookup/:identifier');
  if (lookupParams && method === 'GET') {
    const clean = lookupParams.identifier.trim().replace(/^#/, '');
    const row = await env.DB.prepare('SELECT * FROM rooms WHERE id = ? OR LOWER(room_number) = LOWER(?) LIMIT 1')
      .bind(clean, clean)
      .first<DbRoomRow>();
    if (!row) return errorResponse(`No room found with ID #${clean}.`, 404);
    return jsonResponse({ room: await formatDbRoomSummary(env, row) });
  }

  const verifyParams = matchPath(pathname, '/api/rooms/:id/verify');
  if (verifyParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const room = await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(verifyParams.id).first<DbRoomRow>();
    if (!room) return errorResponse('Room not found.', 404);
    if (!room.is_private) return jsonResponse({ ok: true, allowed: true });
    const body = await readJsonBody<{ passcode?: string }>(request);
    if (isOwnerUser(authRes.user, env) || room.host_id === authRes.user.id) return jsonResponse({ ok: true, allowed: true });
    const valid = room.passcode_hash ? await verifyPassword(String(body.passcode || ''), room.passcode_hash) : false;
    if (!valid) return errorResponse('Incorrect room passcode.', 403);
    return jsonResponse({ ok: true, allowed: true });
  }

  const musicUploadParams = matchPath(pathname, '/api/rooms/:id/music-upload');
  if (musicUploadParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { filename, mimeType, bytes } = await readUploadBytes(request, 'track.mp3');
    if (bytes.length === 0 || bytes.length > 25 * 1024 * 1024) {
      return errorResponse('Music file must be between 1 byte and 25 MB.', 400);
    }
    const up = await putR2Buffer(env, 'rooms', `music/${musicUploadParams.id}`, filename, bytes, mimeType || 'audio/mpeg');
    return jsonResponse({ url: up.url, title: filename }, 201);
  }

  // Live Room State GET & Action POST (Cloudflare Pages serverless live rooms)
  const liveParams = matchPath(pathname, '/api/rooms/:id/live');
  if (liveParams && method === 'GET') {
    const room = await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(liveParams.id).first<DbRoomRow>();
    if (!room) return errorResponse('Room not found.', 404);
    return jsonResponse(await buildLiveRoomPayload(env, room));
  }

  const actionParams = matchPath(pathname, '/api/rooms/:id/action');
  if (actionParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { user } = authRes;
    const room = await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(actionParams.id).first<DbRoomRow>();
    if (!room) return errorResponse('Room not found.', 404);
    const body = await readJsonBody<Record<string, unknown>>(request);
    const state = await buildLiveRoomPayload(env, room);
    const members = [...state.members];
    const lockedSeats = new Set<number>(state.lockedSeats);
    let stageLocked = state.stageLocked;
    let music = { ...state.music };
    const profile = await mapUserProfileAsync(env, user);

    type LiveMember = RoomMember & { joinedAt?: number; adminMuted?: boolean };
    const ensureMember = (): LiveMember => {
      let m = members.find((x) => x.userId === user.id) as LiveMember | undefined;
      if (!m) {
        m = {
          userId: user.id,
          displayName: user.display_name,
          username: user.username,
          avatarUrl: profile.avatarUrl,
          role: user.role,
          vipTier: profile.vipTier,
          idLevel: profile.idLevel,
          giftingLevel: profile.giftingLevel,
          gameLevel: profile.gameLevel,
          decorations: profile.decorations,
          activeFrameMeta: profile.activeFrameMeta || null,
          seatIndex: null,
          isMuted: false,
          adminMuted: false,
          isSpeaking: false,
          isHost: room.host_id === user.id,
          joinedAt: Date.now(),
        };
        members.push(m);
      } else {
        m.joinedAt = Date.now();
        m.displayName = user.display_name;
        m.avatarUrl = profile.avatarUrl;
      }
      return m;
    };

    const actionType = String(body.type || '');
    if (actionType === 'room:join') {
      ensureMember();
    } else if (actionType === 'room:leave') {
      const idx = members.findIndex((x) => x.userId === user.id);
      if (idx >= 0) members.splice(idx, 1);
    } else if (actionType === 'seat:take') {
      const m = ensureMember();
      const seatIndex = Number(body.seatIndex);
      if (!Number.isInteger(seatIndex) || seatIndex < 0 || seatIndex >= room.max_seats) {
        return errorResponse('Invalid seat index.', 400);
      }
      if ((stageLocked || lockedSeats.has(seatIndex)) && !canEditRoomSettings(user, room)) {
        return errorResponse('This mic seat is locked.', 403);
      }
      if (members.some((o) => o.userId !== user.id && o.seatIndex === seatIndex)) {
        return errorResponse('That mic seat is already occupied.', 409);
      }
      m.seatIndex = seatIndex;
    } else if (actionType === 'seat:leave') {
      const m = ensureMember();
      m.seatIndex = null;
      m.isSpeaking = false;
    } else if (actionType === 'seat:mute') {
      const m = ensureMember();
      m.isMuted = Boolean(body.muted);
    } else if (actionType === 'seat:lock-seat') {
      if (!canEditRoomSettings(user, room)) return errorResponse('Host/admin access required.', 403);
      const seatIndex = Number(body.seatIndex);
      if (body.locked) lockedSeats.add(seatIndex);
      else lockedSeats.delete(seatIndex);
    } else if (actionType === 'seat:lock-all') {
      if (!canEditRoomSettings(user, room)) return errorResponse('Host/admin access required.', 403);
      stageLocked = Boolean(body.locked);
    } else if (actionType === 'seat:kick' && typeof body.targetUserId === 'string') {
      if (!canEditRoomSettings(user, room)) return errorResponse('Host/admin access required.', 403);
      const t = members.find((m) => m.userId === body.targetUserId);
      if (t) t.seatIndex = null;
    } else if (actionType === 'seat:mute-user' && typeof body.targetUserId === 'string') {
      if (!canEditRoomSettings(user, room)) return errorResponse('Host/admin access required.', 403);
      const t = members.find((m) => m.userId === body.targetUserId) as LiveMember | undefined;
      if (t) t.adminMuted = Boolean(body.muted);
    } else if (actionType === 'chat:send') {
      const text = String(body.text || '').trim().slice(0, 500);
      if (!text) return errorResponse('Message cannot be empty.', 400);
      await env.DB.prepare(
        `INSERT INTO room_messages (id, room_id, sender_id, sender_name, sender_avatar_url, sender_vip_tier, message_type, text, bubble_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'chat', ?, ?, ?)`
      )
        .bind(
          crypto.randomUUID(),
          room.id,
          user.id,
          user.display_name,
          profile.avatarUrl,
          profile.vipTier || 'none',
          text,
          profile.decorations?.chatBubble || 'classic',
          new Date().toISOString()
        )
        .run();
      await env.DB.prepare('UPDATE users SET xp = xp + 5 WHERE id = ?').bind(user.id).run();
    } else if (actionType === 'gift:send') {
      const receiverId = String(body.receiverId || '');
      const giftId = String(body.giftId || '');
      const quantity = Math.max(1, Math.min(999, Math.floor(Number(body.quantity || 1))));
      const cat = await getResolvedGiftCatalog(env, { includeDisabled: false });
      const gift = [...cat.builtIn, ...cat.custom].find((g) => g.id === giftId);
      const receiver = await getUserById(env, receiverId);
      if (!gift || !receiver) return errorResponse('Select a valid recipient and gift.', 404);
      const totalCost = gift.cost * quantity;
      await awardUserCoins(env, user.id, -totalCost, `Sent ${quantity}x ${gift.name} to ${receiver.display_name}`, {
        category: 'gifts',
        roomId: room.id,
      });
      const hostShare = Math.floor(totalCost * 0.5);
      await env.DB.prepare(
        'UPDATE users SET gifts_received_value = gifts_received_value + ?, diamonds = diamonds + ? WHERE id = ?'
      )
        .bind(totalCost, hostShare, receiver.id)
        .run();
      await env.DB.prepare('UPDATE users SET gifts_sent_value = gifts_sent_value + ?, xp = xp + ? WHERE id = ?')
        .bind(totalCost, Math.max(10, Math.floor(totalCost * 0.05)), user.id)
        .run();
      await env.DB.prepare(
        `INSERT INTO gift_transactions (id, sender_id, receiver_id, room_id, gift_id, gift_name, coin_cost, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(crypto.randomUUID(), user.id, receiver.id, room.id, gift.id, gift.name, totalCost, new Date().toISOString())
        .run();
      await env.DB.prepare(
        `INSERT INTO room_messages (id, room_id, sender_id, sender_name, sender_avatar_url, sender_vip_tier, message_type, text, gift_id, gift_name, combo_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'gift', ?, ?, ?, ?, ?)`
      )
        .bind(
          crypto.randomUUID(),
          room.id,
          user.id,
          user.display_name,
          profile.avatarUrl,
          profile.vipTier || 'none',
          `${user.display_name} sent ${quantity}x ${gift.emoji} ${gift.name} to ${receiver.display_name}!`,
          gift.id,
          gift.name,
          quantity,
          new Date().toISOString()
        )
        .run();
    } else if (actionType === 'music:update') {
      ensureMember();
      music = {
        trackId: typeof body.trackId === 'string' ? body.trackId : music.trackId,
        customTitle: typeof body.customTitle === 'string' ? body.customTitle : music.customTitle,
        customUrl: typeof body.customUrl === 'string' ? body.customUrl : music.customUrl,
        youtubeVideoId: typeof body.youtubeVideoId === 'string' ? body.youtubeVideoId : music.youtubeVideoId,
        isPlaying: typeof body.isPlaying === 'boolean' ? body.isPlaying : music.isPlaying,
        positionSec: typeof body.positionSec === 'number' ? body.positionSec : music.positionSec,
        updatedAt: Date.now(),
        controllerName: user.display_name,
      };
    }

    await saveLiveState(env, room.id, {
      members,
      lockedSeats: Array.from(lockedSeats),
      stageLocked,
      music,
      game: state.game,
    });

    return jsonResponse({ state: await buildLiveRoomPayload(env, room) });
  }

  // Room Settings, Seats, Delete, Theme & Cover Uploads -> R2 'royal-jutt-rooms'
  const seatsParams = matchPath(pathname, '/api/rooms/:id/seats');
  if (seatsParams && method === 'PATCH') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const room = await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(seatsParams.id).first<DbRoomRow>();
    if (!room) return errorResponse('Room not found.', 404);
    if (!canEditRoomSettings(authRes.user, room)) return errorResponse('Admin or host access required.', 403);
    const body = await readJsonBody<{ maxSeats?: number }>(request);
    const maxSeats = Math.max(4, Math.min(30, Math.floor(Number(body.maxSeats || 8))));
    await env.DB.prepare('UPDATE rooms SET max_seats = ? WHERE id = ?').bind(maxSeats, room.id).run();
    return jsonResponse({ room: await formatDbRoomSummary(env, (await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(room.id).first<DbRoomRow>())!) });
  }

  const settingsParams = matchPath(pathname, '/api/rooms/:id/settings');
  if (settingsParams && method === 'PATCH') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const room = await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(settingsParams.id).first<DbRoomRow>();
    if (!room) return errorResponse('Room not found.', 404);
    if (!canEditRoomSettings(authRes.user, room)) return errorResponse('Host/admin access required.', 403);
    const b = await readJsonBody<Record<string, unknown>>(request);
    const nextName = typeof b.name === 'string' && b.name.trim().length >= 3 ? b.name.trim().slice(0, 48) : room.name;
    const nextTopic = typeof b.topic === 'string' ? b.topic.trim().slice(0, 120) : room.topic;
    const nextAnn = typeof b.announcement === 'string' ? b.announcement.trim().slice(0, 400) : room.announcement;
    const nextMode = b.roomMode !== undefined ? normalizeRoomMode(b.roomMode) : normalizeRoomMode(room.room_mode);
    const nextChat = b.chatPermission !== undefined ? normalizeRoomChatPermission(b.chatPermission) : normalizeRoomChatPermission(room.chat_permission);
    const nextMic = b.micPermission !== undefined ? normalizeRoomMicPermission(b.micPermission) : normalizeRoomMicPermission(room.mic_permission);
    const nextSuperMic = b.superMicEnabled !== undefined ? (b.superMicEnabled ? 1 : 0) : room.super_mic_enabled;
    const nextTheme = b.themeId !== undefined ? normalizeRoomThemeId(b.themeId) : room.theme_id;
    const nextSeats = b.maxSeats !== undefined ? Math.max(4, Math.min(30, Math.floor(Number(b.maxSeats)))) : room.max_seats;
    const nextBg = b.clearCustomBg ? null : room.custom_bg_url;

    await env.DB.prepare(
      `UPDATE rooms SET name = ?, topic = ?, announcement = ?, room_mode = ?, chat_permission = ?, mic_permission = ?, super_mic_enabled = ?, theme_id = ?, max_seats = ?, custom_bg_url = ? WHERE id = ?`
    )
      .bind(nextName, nextTopic, nextAnn, nextMode, nextChat, nextMic, nextSuperMic, nextTheme, nextSeats, nextBg, room.id)
      .run();
    const updated = (await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(room.id).first<DbRoomRow>())!;
    return jsonResponse({ room: await formatDbRoomSummary(env, updated) });
  }

  const ctrlRoomPatch = matchPath(pathname, '/api/control/rooms/:id');
  if (ctrlRoomPatch && method === 'PATCH') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const room = await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(ctrlRoomPatch.id).first<DbRoomRow>();
    if (!room) return errorResponse('Room not found.', 404);
    if (!isOwnerUser(authRes.user, env) && !hasPermission(authRes.user, 'manage_rooms')) {
      return errorResponse('Staff room management permission required.', 403);
    }
    const b = await readJsonBody<{ name?: string; topic?: string; themeId?: string; maxSeats?: number; entryPolicy?: unknown; assignedStaffIds?: string[] }>(request);
    const nextName = b.name ? b.name.trim().slice(0, 48) : room.name;
    const nextTopic = b.topic !== undefined ? b.topic.trim().slice(0, 120) : room.topic;
    const nextTheme = b.themeId ? normalizeRoomThemeId(b.themeId) : room.theme_id;
    const nextSeats = b.maxSeats ? Math.max(4, Math.min(30, Math.floor(b.maxSeats))) : room.max_seats;
    const nextPolicy = b.entryPolicy ? JSON.stringify(b.entryPolicy) : room.entry_policy_json;
    const nextStaff = Array.isArray(b.assignedStaffIds) ? JSON.stringify(b.assignedStaffIds) : room.assigned_staff_ids_json;
    await env.DB.prepare(
      'UPDATE rooms SET name = ?, topic = ?, theme_id = ?, max_seats = ?, entry_policy_json = ?, assigned_staff_ids_json = ? WHERE id = ?'
    )
      .bind(nextName, nextTopic, nextTheme, nextSeats, nextPolicy, nextStaff, room.id)
      .run();
    return jsonResponse({ room: await formatDbRoomSummary(env, (await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(room.id).first<DbRoomRow>())!) });
  }

  const delRoomParams = matchPath(pathname, '/api/rooms/:id');
  if (delRoomParams && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const room = await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(delRoomParams.id).first<DbRoomRow>();
    if (!room) return errorResponse('Room not found.', 404);
    if (!isOwnerUser(authRes.user, env) && room.host_id !== authRes.user.id) {
      return errorResponse('Only Owner or Room Host can delete a room.', 403);
    }
    await env.DB.prepare('DELETE FROM rooms WHERE id = ?').bind(room.id).run();
    return jsonResponse({ deleted: true, id: room.id });
  }

  const themeUploadParams = matchPath(pathname, '/api/rooms/:id/theme-upload');
  if (themeUploadParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const room = await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(themeUploadParams.id).first<DbRoomRow>();
    if (!room) return errorResponse('Room not found.', 404);
    if (!canEditRoomSettings(authRes.user, room) && authRes.user.vip_tier === 'none') {
      return errorResponse('Only Host, VIPs, or Staff can upload a custom wallpaper.', 403);
    }
    const { filename, mimeType, bytes } = await readUploadBytes(request, 'theme.jpg');
    const ext = detectImageExt(filename, mimeType);
    if (!ext || bytes.length === 0) return errorResponse('Invalid image file.', 400);
    const up = await putR2Buffer(env, 'rooms', `themes/${room.id}`, `theme${ext}`, bytes, ALLOWED_IMAGE_EXTS[ext] || 'image/jpeg');
    await env.DB.prepare('UPDATE rooms SET custom_bg_url = ? WHERE id = ?').bind(up.url, room.id).run();
    const updated = (await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(room.id).first<DbRoomRow>())!;
    return jsonResponse({ customBgUrl: up.url, room: await formatDbRoomSummary(env, updated) }, 201);
  }

  const coverUploadParams = matchPath(pathname, '/api/rooms/:id/cover-upload');
  if (coverUploadParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const room = await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(coverUploadParams.id).first<DbRoomRow>();
    if (!room) return errorResponse('Room not found.', 404);
    if (!canEditRoomSettings(authRes.user, room)) return errorResponse('Host/admin access required.', 403);
    const { filename, mimeType, bytes } = await readUploadBytes(request, 'cover.jpg');
    const ext = detectImageExt(filename, mimeType);
    if (!ext || bytes.length === 0 || bytes.length > 8 * 1024 * 1024) return errorResponse('Upload a valid image up to 8 MB.', 400);
    const up = await putR2Buffer(env, 'rooms', `covers/${room.id}`, `cover${ext}`, bytes, ALLOWED_IMAGE_EXTS[ext] || 'image/jpeg');
    await env.DB.prepare('UPDATE rooms SET cover_url = ? WHERE id = ?').bind(up.url, room.id).run();
    const updated = (await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(room.id).first<DbRoomRow>())!;
    return jsonResponse({ url: up.url, room: await formatDbRoomSummary(env, updated) }, 201);
  }

  const visitParams = matchPath(pathname, '/api/rooms/:id/visit');
  if (visitParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    await env.DB.prepare(
      `INSERT INTO room_visits (user_id, room_id, visited_at) VALUES (?, ?, ?)
       ON CONFLICT(user_id, room_id) DO UPDATE SET visited_at = excluded.visited_at`
    )
      .bind(authRes.user.id, visitParams.id, new Date().toISOString())
      .run();
    return jsonResponse({ ok: true });
  }

  const contribParams = matchPath(pathname, '/api/rooms/:id/contributions');
  if (contribParams && method === 'GET') {
    const rows = await env.DB.prepare(
      `SELECT gt.sender_id as userId, SUM(gt.coin_cost) as totalCoins, COUNT(*) as giftCount, u.username, u.display_name as displayName, u.avatar_url as avatarUrl, u.vip_tier as vipTier
       FROM gift_transactions gt JOIN users u ON u.id = gt.sender_id
       WHERE gt.room_id = ? GROUP BY gt.sender_id ORDER BY totalCoins DESC LIMIT 25`
    )
      .bind(contribParams.id)
      .all();
    return jsonResponse({ contributors: rows.results || [] });
  }

  const modParams = matchPath(pathname, '/api/rooms/:id/moderation');
  if (modParams && method === 'GET') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const room = await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(modParams.id).first<DbRoomRow>();
    if (!room) return errorResponse('Room not found.', 404);
    const adminIds = parseJsonStringArray(room.room_admins_json);
    const blacklist = parseJsonStringArray(room.blacklist_json);
    const admins = [];
    for (const id of adminIds) {
      const u = await getUserById(env, id);
      if (u) admins.push(await mapPublicUserAsync(env, u));
    }
    const kicks = await env.DB.prepare('SELECT * FROM room_kick_history WHERE room_id = ? ORDER BY created_at DESC LIMIT 30')
      .bind(room.id)
      .all();
    return jsonResponse({ admins, blacklistIds: blacklist, kickHistory: kicks.results || [] });
  }

  const addAdminParams = matchPath(pathname, '/api/rooms/:id/admins');
  if (addAdminParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const room = await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(addAdminParams.id).first<DbRoomRow>();
    if (!room) return errorResponse('Room not found.', 404);
    if (room.host_id !== authRes.user.id && !isOwnerUser(authRes.user, env)) return errorResponse('Host access required.', 403);
    const b = await readJsonBody<{ targetUserId?: string }>(request);
    const list = new Set(parseJsonStringArray(room.room_admins_json));
    if (b.targetUserId) list.add(b.targetUserId);
    await env.DB.prepare('UPDATE rooms SET room_admins_json = ? WHERE id = ?').bind(JSON.stringify(Array.from(list)), room.id).run();
    return jsonResponse({ roomAdminIds: Array.from(list) });
  }

  const delAdminParams = matchPath(pathname, '/api/rooms/:id/admins/:targetUserId');
  if (delAdminParams && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const room = await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(delAdminParams.id).first<DbRoomRow>();
    if (!room) return errorResponse('Room not found.', 404);
    if (room.host_id !== authRes.user.id && !isOwnerUser(authRes.user, env)) return errorResponse('Host access required.', 403);
    const next = parseJsonStringArray(room.room_admins_json).filter((id) => id !== delAdminParams.targetUserId);
    await env.DB.prepare('UPDATE rooms SET room_admins_json = ? WHERE id = ?').bind(JSON.stringify(next), room.id).run();
    return jsonResponse({ roomAdminIds: next });
  }

  const cleanChatParams = matchPath(pathname, '/api/rooms/:id/clean-chat');
  if (cleanChatParams && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const room = await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(cleanChatParams.id).first<DbRoomRow>();
    if (!room) return errorResponse('Room not found.', 404);
    if (!canEditRoomSettings(authRes.user, room)) return errorResponse('Host/admin access required.', 403);
    await env.DB.prepare('DELETE FROM room_messages WHERE room_id = ?').bind(room.id).run();
    return jsonResponse({ ok: true });
  }

  const activityParams = matchPath(pathname, '/api/rooms/:id/activity');
  if (activityParams && method === 'GET') {
    const kicks = await env.DB.prepare('SELECT * FROM room_kick_history WHERE room_id = ? ORDER BY created_at DESC LIMIT 20')
      .bind(activityParams.id)
      .all();
    return jsonResponse({ logs: kicks.results || [] });
  }

  // Lucky Bags
  const bagsGet = matchPath(pathname, '/api/rooms/:id/lucky-bags');
  if (bagsGet && method === 'GET') {
    const rows = await env.DB.prepare('SELECT * FROM room_lucky_bags WHERE room_id = ? ORDER BY created_at DESC LIMIT 20')
      .bind(bagsGet.id)
      .all();
    return jsonResponse({ luckyBags: rows.results || [] });
  }

  if (bagsGet && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ totalCoins?: number; totalClaims?: number; message?: string }>(request);
    const totalCoins = Math.max(100, Math.floor(Number(b.totalCoins || 1000)));
    const totalSlots = Math.max(1, Math.min(50, Math.floor(Number(b.totalClaims || 5))));
    await awardUserCoins(env, authRes.user.id, -totalCoins, 'Dropped Room Lucky Bag', { category: 'gifts', roomId: bagsGet.id });
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    await env.DB.prepare(
      `INSERT INTO room_lucky_bags (id, room_id, creator_id, creator_name, creator_avatar_url, message, total_coins, total_slots, remaining_coins, remaining_slots, claims_json, status, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 'active', ?, ?)`
    )
      .bind(id, bagsGet.id, authRes.user.id, authRes.user.display_name, authRes.user.avatar_url || null, String(b.message || ''), totalCoins, totalSlots, totalCoins, totalSlots, expires, now)
      .run();
    return jsonResponse({ ok: true, id }, 201);
  }

  const bagClaim = matchPath(pathname, '/api/rooms/:id/lucky-bags/:bagId/claim');
  if (bagClaim && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const bag = await env.DB.prepare('SELECT * FROM room_lucky_bags WHERE id = ? AND room_id = ?')
      .bind(bagClaim.bagId, bagClaim.id)
      .first<Record<string, unknown>>();
    if (!bag) return errorResponse('Lucky Bag not found.', 404);
    let claims: Array<string | { userId: string; userName?: string; amount?: number; claimedAt?: string }> = [];
    try {
      const parsed = JSON.parse(String(bag.claims_json ?? bag.claimed_user_ids_json ?? '[]'));
      if (Array.isArray(parsed)) claims = parsed;
    } catch {}
    const claimedIds = claims.map((c) => (typeof c === 'string' ? c : String(c.userId || ''))).filter(Boolean);
    if (claimedIds.includes(authRes.user.id)) return errorResponse('You already claimed this Lucky Bag.', 400);
    const remaining = Number(bag.remaining_coins || 0);
    const totalSlots = Math.max(1, Number(bag.total_slots ?? bag.total_claims ?? 1));
    if (remaining <= 0 || claimedIds.length >= totalSlots) {
      return errorResponse('This Lucky Bag is already empty.', 400);
    }
    const slotsLeft = Math.max(1, totalSlots - claimedIds.length);
    const share = slotsLeft === 1 ? remaining : Math.max(1, Math.floor(remaining / slotsLeft));
    claims.push({ userId: authRes.user.id, userName: authRes.user.display_name, amount: share, claimedAt: new Date().toISOString() });
    const nextCoins = Math.max(0, remaining - share);
    const nextSlots = Math.max(0, slotsLeft - 1);
    const nextStatus = nextCoins <= 0 || nextSlots <= 0 ? 'finished' : 'active';
    await env.DB.prepare('UPDATE room_lucky_bags SET remaining_coins = ?, remaining_slots = ?, claims_json = ?, status = ? WHERE id = ?')
      .bind(nextCoins, nextSlots, JSON.stringify(claims), nextStatus, bagClaim.bagId)
      .run();
    const updated = await awardUserCoins(env, authRes.user.id, share, 'Claimed Lucky Bag reward', { category: 'bonus', roomId: bagClaim.id });
    return jsonResponse({ amount: share, user: await mapUserProfileAsync(env, updated) });
  }

  // PK Battles
  const pkParams = matchPath(pathname, '/api/rooms/:id/pk');
  if (pkParams && method === 'GET') {
    const pkRow = await env.DB.prepare('SELECT * FROM room_pk_battles WHERE room_id = ? ORDER BY started_at DESC LIMIT 1')
      .bind(pkParams.id)
      .first<Record<string, unknown>>();
    return jsonResponse({ pkBattle: pkRow || null });
  }

  const pkStart = matchPath(pathname, '/api/rooms/:id/pk/start');
  if (pkStart && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const room = await env.DB.prepare('SELECT * FROM rooms WHERE id = ?').bind(pkStart.id).first<DbRoomRow>();
    if (!room) return errorResponse('Room not found.', 404);
    if (!canEditRoomSettings(authRes.user, room)) return errorResponse('Host/admin access required.', 403);
    const b = await readJsonBody<{ title?: string; mode?: '1v1' | 'team'; durationSec?: number; leftName?: string; rightName?: string }>(request);
    const durationSec = Math.max(60, Math.min(900, Math.floor(Number(b.durationSec || 180))));
    const id = crypto.randomUUID();
    const startedAt = Date.now();
    const endsAt = startedAt + durationSec * 1000;
    const nowIso = new Date().toISOString();
    const left = { label: b.leftName || 'Red Team', score: 0, avatarUrl: authRes.user.avatar_url };
    const right = { label: b.rightName || 'Blue Team', score: 0, avatarUrl: '' };
    await env.DB.prepare(
      `INSERT INTO room_pk_battles (id, room_id, title, status, left_json, right_json, duration_sec, started_at, ends_at, started_by_id, started_by_name, created_at)
       VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, room.id, String(b.title || 'Royal PK Battle').slice(0, 64), JSON.stringify(left), JSON.stringify(right), durationSec, startedAt, endsAt, authRes.user.id, authRes.user.display_name, nowIso)
      .run();
    return jsonResponse({ pkBattle: { id, roomId: room.id, status: 'active', title: b.title || 'Royal PK Battle', durationSec, startedAt, endsAt, winnerSide: null, left, right, startedById: authRes.user.id, startedByName: authRes.user.display_name } }, 201);
  }

  const pkEnd = matchPath(pathname, '/api/rooms/:id/pk/end');
  if (pkEnd && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    await env.DB.prepare("UPDATE room_pk_battles SET status = 'finished' WHERE room_id = ? AND status = 'active'")
      .bind(pkEnd.id)
      .run();
    return jsonResponse({ ok: true });
  }

  // Room Galleries (Media uploads to R2 'royal-jutt-rooms')
  const galList = matchPath(pathname, '/api/rooms/:roomId/galleries');
  if (galList && method === 'GET') {
    const caller = await resolveAuthUser(request, env);
    const rows = await env.DB.prepare('SELECT * FROM room_owner_galleries WHERE room_id = ? ORDER BY created_at DESC')
      .bind(galList.roomId)
      .all<Record<string, unknown>>();
    const galleries = [];
    for (const g of rows.results || []) {
      const items = await env.DB.prepare('SELECT * FROM gallery_media_items WHERE gallery_id = ? ORDER BY created_at DESC')
        .bind(String(g.id))
        .all<Record<string, unknown>>();
      const unlocked =
        !caller
          ? false
          : g.owner_id === caller.id ||
            Number(g.coin_price || 0) <= 0 ||
            Boolean(await env.DB.prepare('SELECT id FROM gallery_access_purchases WHERE gallery_id = ? AND user_id = ?').bind(String(g.id), caller.id).first());
      galleries.push({
        id: g.id,
        roomId: g.room_id,
        ownerId: g.owner_id,
        name: g.title,
        title: g.title,
        galleryType: g.gallery_type || 'standard',
        isLocked: g.gallery_type !== 'standard' || Number(g.coin_price || 0) > 0,
        coinPrice: Number(g.coin_price || 0),
        isUnlocked: unlocked,
        mediaItems: unlocked
          ? (items.results || []).map((m) => ({
              id: m.id,
              galleryId: m.gallery_id,
              mediaUrl: m.media_url,
              mediaType: m.media_type,
              filename: m.filename,
              fileSize: Number(m.file_size || 0),
              createdAt: m.created_at,
            }))
          : [],
        itemCount: (items.results || []).length,
        createdAt: g.created_at,
      });
    }
    return jsonResponse({ galleries });
  }

  if (galList && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const b = await readJsonBody<{ id?: string; name?: string; title?: string; isLocked?: boolean; galleryType?: string; coinPrice?: number }>(request);
    const id = b.id || crypto.randomUUID();
    const now = new Date().toISOString();
    const title = String(b.title || b.name || 'Room Gallery').slice(0, 60);
    const galleryType = b.galleryType || (b.isLocked ? 'vip' : 'standard');
    await env.DB.prepare(
      `INSERT INTO room_owner_galleries (id, room_id, owner_id, title, gallery_type, coin_price, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET title = excluded.title, gallery_type = excluded.gallery_type, coin_price = excluded.coin_price, updated_at = excluded.updated_at`
    )
      .bind(id, galList.roomId, authRes.user.id, title, galleryType, Math.max(0, Math.floor(Number(b.coinPrice || 0))), now, now)
      .run();
    return jsonResponse({ ok: true, id }, 201);
  }

  const galUpload = matchPath(pathname, '/api/rooms/:roomId/galleries/:galleryId/gallery-upload');
  if (galUpload && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const { filename, mimeType, bytes } = await readUploadBytes(request, 'gallery.jpg');
    const isVideo = mimeType.startsWith('video/') || /\.(mp4|mov|webm|m4v|avi)$/i.test(filename);
    const ext = isVideo ? (mimeType.includes('webm') ? '.webm' : '.mp4') : (detectImageExt(filename, mimeType) || '.jpg');
    const mime = isVideo ? (ext === '.webm' ? 'video/webm' : 'video/mp4') : (ALLOWED_IMAGE_EXTS[ext] || 'image/jpeg');
    const uploaded = await putR2Buffer(env, 'rooms', `galleries/${galUpload.roomId}`, `gal${ext}`, bytes, mime);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO gallery_media_items (id, gallery_id, room_id, owner_id, media_url, media_type, file_size, filename, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, galUpload.galleryId, galUpload.roomId, authRes.user.id, uploaded.url, isVideo ? 'video' : 'image', bytes.length, filename, now)
      .run();
    return jsonResponse({ mediaItem: { id, galleryId: galUpload.galleryId, mediaUrl: uploaded.url, mediaType: isVideo ? 'video' : 'image', filename, createdAt: now } }, 201);
  }

  const galDel = matchPath(pathname, '/api/rooms/:roomId/galleries/media/:mediaId');
  if (galDel && method === 'DELETE') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    await env.DB.prepare('DELETE FROM gallery_media_items WHERE id = ? AND owner_id = ?')
      .bind(galDel.mediaId, authRes.user.id)
      .run();
    return jsonResponse({ ok: true });
  }

  const galBuy = matchPath(pathname, '/api/rooms/galleries/:galleryId/purchase');
  if (galBuy && method === 'POST') {
    const authRes = await requireAuth(request, env);
    if ('response' in authRes) return authRes.response;
    const gal = await env.DB.prepare('SELECT * FROM room_owner_galleries WHERE id = ?')
      .bind(galBuy.galleryId)
      .first<Record<string, unknown>>();
    if (!gal) return errorResponse('Gallery not found.', 404);
    const price = Math.max(0, Math.floor(Number(gal.coin_price || 0)));
    let updatedUser = authRes.user;
    if (price > 0) {
      updatedUser = await awardUserCoins(env, authRes.user.id, -price, `Unlocked gallery: ${gal.title}`, { category: 'store', roomId: String(gal.room_id) });
      await awardUserCoins(env, String(gal.owner_id), Math.floor(price * 0.7), `Gallery sale: ${gal.title}`, { category: 'gifts', roomId: String(gal.room_id) });
    }
    await env.DB.prepare(
      'INSERT OR IGNORE INTO gallery_access_purchases (id, gallery_id, user_id, coins_paid, created_at) VALUES (?, ?, ?, ?, ?)'
    )
      .bind(crypto.randomUUID(), galBuy.galleryId, authRes.user.id, price, new Date().toISOString())
      .run();
    return jsonResponse({ ok: true, coinsPaid: price, user: await mapUserProfileAsync(env, updatedUser) });
  }

  return null;
}
