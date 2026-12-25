/**
 * Cloudflare R2 Media Storage Configuration & Helpers
 *
 * Uses two Cloudflare R2 buckets:
 *   - 'royal-jutt-gifts' (gifts & animations)
 *   - 'royal-jutt-rooms' (room covers, room backgrounds, galleries, avatars, frames, banners, DM media)
 */

import type React from 'react';

const DEFAULT_R2_PUBLIC_BASE = 'https://pub-ca3095349d00486289fb9c2891b547b2.r2.dev';
const metaEnv = (typeof import.meta !== 'undefined' ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env : undefined);
const envGiftsBase = metaEnv?.VITE_R2_GIFTS_PUBLIC_URL || '';
const envRoomsBase = metaEnv?.VITE_R2_ROOMS_PUBLIC_URL || '';

export const R2_PUBLIC_BASE_URL = DEFAULT_R2_PUBLIC_BASE;
export const R2_GIFTS_BASE_URL = (envGiftsBase ? envGiftsBase.replace(/\/$/, '') : `${DEFAULT_R2_PUBLIC_BASE}/Gifts`);
export const R2_ROOMS_BASE_URL = (envRoomsBase ? envRoomsBase.replace(/\/$/, '') : `${DEFAULT_R2_PUBLIC_BASE}/Rooms`);

// High-fidelity bundled local fallback assets
export const FALLBACK_MEDIA = {
  // Avatars
  avatarEmperor: '/assets/avatars/avatar_emperor.jpg',
  avatarEmpress: '/assets/avatars/avatar_empress.jpg',
  crest: '/assets/avatars/avatar_crest.jpg',
  crown: '/assets/avatars/avatar_crown.jpg',

  // Room Covers
  roomLobbyHero: '/src/assets/images/room_lobby_hero_1797640175848.jpg',
  loungeBanner: '/src/assets/images/lounge_banner_velvet_1797175834995.jpg',
  vipBanner: '/src/assets/images/vip_banner_purple_1797640176913.jpg',
  svipBanner: '/src/assets/images/svip_banner_gold_1797640177320.jpg',

  // Transparent Floating Video-Style Gift Icons (exact screen-recording style)
  vgiftLoveBouquet: '/src/assets/images/vgift_love_bouquet.png',
  vgiftFingerHeart: '/src/assets/images/vgift_finger_heart.png',
  vgiftVoiceMic: '/src/assets/images/vgift_voice_mic.png',
  vgiftHeartDome: '/src/assets/images/vgift_heart_dome.png',
  vgiftPinkRoses: '/src/assets/images/vgift_pink_roses.png',
  vgiftCrystalCarousel: '/src/assets/images/vgift_crystal_carousel.png',

  // Specific Gift Icons
  giftCuteCat: '/src/assets/images/gift_cute_cat_1798211184129.jpg',
  giftRoseBouquet: '/src/assets/images/gift_rose_bouquet_1798211182448.jpg',
  giftFunnyMonkey: '/src/assets/images/gift_funny_monkey_1798211183395.jpg',
  giftHappyPuppy: '/src/assets/images/gift_happy_puppy_1798211182977.jpg',
  giftSunflowerSmile: '/src/assets/images/gift_sunflower_smile_1798211185711.jpg',
  giftCutePanda: '/src/assets/images/gift_cute_panda_1798211184198.jpg',
  giftPartyDuck: '/src/assets/images/gift_party_duck_1798211208801.jpg',
  giftCuteBunny: '/src/assets/images/gift_cute_bunny_1798211207267.jpg',
  giftFunnyFrog: '/src/assets/images/gift_funny_frog_1798211204936.jpg',
  cpPearlSeashell: '/src/assets/images/cp_pearl_seashell_1797471064306.jpg',
  cpAuroraPalace: '/src/assets/images/cp_aurora_palace_1797471063932.jpg',
  cpCrescentWhale: '/src/assets/images/cp_crescent_whale_1797471064180.jpg',
  cpLanternGala: '/src/assets/images/cp_lantern_gala_1797471065612.jpg',
  cpRoseGarden: '/src/assets/images/cp_rose_garden_1797471065546.jpg',
  cpCloudKingdom: '/src/assets/images/cp_cloud_kingdom_1797471065994.jpg',
  giftImperialCrown: '/src/assets/images/gift_imperial_crown_1797175836934.jpg',
  dragonTiger: '/src/assets/images/dragon_tiger_icon_1797604840134.jpg',
  luckyJackpot: '/src/assets/images/jackpot_crown_icon_1797604840398.jpg',
  luckySeven: '/src/assets/images/lucky_seven_icon_1797604840296.jpg',
} as const;

// Specific fallback map for gift IDs
export const GIFT_FALLBACK_MAP: Record<string, string> = {
  love_bouquet_hands: FALLBACK_MEDIA.vgiftLoveBouquet,
  finger_heart: FALLBACK_MEDIA.vgiftFingerHeart,
  voice_mic_card: FALLBACK_MEDIA.vgiftVoiceMic,
  heart_dome_bell: FALLBACK_MEDIA.vgiftHeartDome,
  pink_rose_lollipop: FALLBACK_MEDIA.vgiftPinkRoses,
  crystal_carousel: FALLBACK_MEDIA.vgiftCrystalCarousel,
  cute_cat: FALLBACK_MEDIA.giftCuteCat,
  rose_bouquet: FALLBACK_MEDIA.giftRoseBouquet,
  sunflower_smile: FALLBACK_MEDIA.giftSunflowerSmile,
  party_duck: FALLBACK_MEDIA.giftPartyDuck,
  happy_puppy: FALLBACK_MEDIA.giftHappyPuppy,
  cute_bunny: FALLBACK_MEDIA.giftCuteBunny,
  funny_monkey: FALLBACK_MEDIA.giftFunnyMonkey,
  cute_panda: FALLBACK_MEDIA.giftCutePanda,
  funny_frog: FALLBACK_MEDIA.giftFunnyFrog,
  velvet_rose: FALLBACK_MEDIA.vgiftLoveBouquet,
  red_rose: FALLBACK_MEDIA.vgiftPinkRoses,
  love_heart: FALLBACK_MEDIA.vgiftFingerHeart,
  teddy_bear: FALLBACK_MEDIA.giftCutePanda,
  cp_twin_hearts: FALLBACK_MEDIA.cpPearlSeashell,
  cp_royal_rings: FALLBACK_MEDIA.cpAuroraPalace,
  cp_velvet_carriage: FALLBACK_MEDIA.cpCrescentWhale,
  cp_lantern_gala: FALLBACK_MEDIA.cpLanternGala,
  cp_rose_garden: FALLBACK_MEDIA.cpRoseGarden,
  cp_cloud_kingdom: FALLBACK_MEDIA.cpCloudKingdom,
  imperial_crown: FALLBACK_MEDIA.giftImperialCrown,
  exclusive_dragon: FALLBACK_MEDIA.dragonTiger,
  lucky_clover_spin: FALLBACK_MEDIA.giftSunflowerSmile,
  lucky_royal_chest: FALLBACK_MEDIA.giftFunnyFrog,
  lucky_gold_meteor: FALLBACK_MEDIA.giftPartyDuck,
  lucky_clover: FALLBACK_MEDIA.giftSunflowerSmile,
  lucky_star: FALLBACK_MEDIA.giftCuteCat,
  lucky_dice: FALLBACK_MEDIA.giftFunnyMonkey,
  magic_egg: FALLBACK_MEDIA.giftCuteBunny,
  lucky_crown: FALLBACK_MEDIA.giftFunnyFrog,
  vip_golden_dragon: FALLBACK_MEDIA.dragonTiger,
  svip_emperor_dragon_entry: FALLBACK_MEDIA.dragonTiger,
  vip_gorilla_gift: FALLBACK_MEDIA.vipBanner,
  svip_gorilla_box: FALLBACK_MEDIA.svipBanner,
  vip_video_box: FALLBACK_MEDIA.vipBanner,
  svip_sovereign_video_box: FALLBACK_MEDIA.svipBanner,
};

// Fallback map for avatar IDs
export const AVATAR_FALLBACK_MAP: Record<string, string> = {
  emperor: FALLBACK_MEDIA.avatarEmperor,
  empress: FALLBACK_MEDIA.avatarEmpress,
  crest: FALLBACK_MEDIA.crest,
  crown: FALLBACK_MEDIA.crown,
  avatar_emperor: FALLBACK_MEDIA.avatarEmperor,
  avatar_empress: FALLBACK_MEDIA.avatarEmpress,
  royal_jutt_crest: FALLBACK_MEDIA.crest,
  gift_imperial_crown: FALLBACK_MEDIA.crown,
};

/**
 * Builds the canonical Cloudflare R2 URL for a gift icon.
 */
export function getGiftR2IconUrl(giftId: string, ext = 'png'): string {
  const cleanId = giftId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${R2_GIFTS_BASE_URL}/${cleanId}.${ext}`;
}

/**
 * Builds the canonical Cloudflare R2 URL for a gift animation (video/MP4/WebM).
 */
export function getGiftR2AnimationUrl(giftId: string, ext = 'mp4'): string {
  const cleanId = giftId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${R2_GIFTS_BASE_URL}/${cleanId}.${ext}`;
}

/**
 * Resolves the primary URL for a gift icon, loading from Cloudflare R2 /Gifts/
 */
export function resolveGiftIconUrl(
  gift: { id: string; thumbnailUrl?: string | null; videoUrl?: string | null; mediaType?: string } | null | undefined
): string {
  if (!gift) return FALLBACK_MEDIA.giftImperialCrown;
  const rawThumb = gift.thumbnailUrl?.trim();
  if (rawThumb && (rawThumb.startsWith('https://') || rawThumb.startsWith('http://') || rawThumb.startsWith('/'))) {
    return rawThumb;
  }
  // Load from R2 Gifts base
  return getGiftR2IconUrl(gift.id);
}

/**
 * Resolves the primary URL for a gift animation, loading from Cloudflare R2 /Gifts/
 */
export function resolveGiftAnimationUrl(
  gift: { id: string; videoUrl?: string | null; mediaType?: string } | null | undefined
): string | null {
  if (!gift) return null;
  const rawVideo = gift.videoUrl?.trim();
  if (rawVideo && (rawVideo.startsWith('https://') || rawVideo.startsWith('http://') || rawVideo.startsWith('/'))) {
    return rawVideo;
  }
  if (gift.mediaType === 'video' || isFullScreenGiftCategory(gift.id)) {
    return getGiftR2AnimationUrl(gift.id);
  }
  return null;
}

function isFullScreenGiftCategory(id: string): boolean {
  return (
    id.startsWith('cp_') ||
    id.startsWith('vip_') ||
    id.startsWith('svip_') ||
    id.includes('dragon') ||
    id.includes('fireworks') ||
    id.includes('throne')
  );
}

/**
 * Gets a clean fallback image for a gift when R2 file is not found (404/network error).
 */
export function getGiftFallbackThumbnail(
  gift: { id: string; thumbnailUrl?: string | null } | string | null | undefined
): string {
  const id = typeof gift === 'string' ? gift : gift?.id;
  if (id && GIFT_FALLBACK_MAP[id]) {
    return GIFT_FALLBACK_MAP[id];
  }
  return FALLBACK_MEDIA.giftImperialCrown;
}

/**
 * Builds the canonical Cloudflare R2 URL for a room cover image.
 */
export function getRoomR2CoverUrl(roomIdentifier: string, ext = 'jpg'): string {
  const cleanId = roomIdentifier.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${R2_ROOMS_BASE_URL}/${cleanId}.${ext}`;
}

/**
 * Builds the canonical Cloudflare R2 URL for a room/user avatar.
 */
export function getRoomR2AvatarUrl(avatarIdentifier: string, ext = 'jpg'): string {
  const cleanId = avatarIdentifier.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${R2_ROOMS_BASE_URL}/${cleanId}.${ext}`;
}

/**
 * Resolves a room cover URL, loading from Cloudflare R2 /Rooms/
 */
export function resolveRoomCoverUrl(
  room: { id?: string; coverUrl?: string | null; themeId?: string } | null | undefined
): string {
  if (!room) return `${R2_ROOMS_BASE_URL}/room_lobby_hero.jpg`;
  const raw = room.coverUrl?.trim();
  if (raw && (raw.startsWith('https://') || raw.startsWith('http://') || raw.startsWith('/'))) {
    return raw;
  }
  const identifier = room.id ? `${room.id}_cover` : `${room.themeId || 'default'}_cover`;
  return getRoomR2CoverUrl(identifier);
}

/**
 * Gets a clean fallback image for a room cover when R2 file is not found.
 */
export function getRoomCoverFallback(themeId?: string): string {
  if (themeId?.includes('vip') || themeId?.includes('gold')) {
    return FALLBACK_MEDIA.svipBanner;
  }
  if (themeId?.includes('velvet') || themeId?.includes('purple')) {
    return FALLBACK_MEDIA.loungeBanner;
  }
  return FALLBACK_MEDIA.roomLobbyHero;
}

/**
 * Resolves an avatar URL, loading from Cloudflare R2 /Rooms/
 */
export function resolveAvatarUrl(avatarUrlOrId?: string | null): string {
  if (!avatarUrlOrId || !avatarUrlOrId.trim()) {
    return `${R2_ROOMS_BASE_URL}/avatar_emperor.jpg`;
  }
  const trimmed = avatarUrlOrId.trim();
  // If it's already an absolute URL or local path, return it
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  // If it's an ID like 'emperor' or 'empress'
  return getRoomR2AvatarUrl(`avatar_${trimmed}`);
}

/**
 * Gets a clean fallback image for an avatar when R2 file is not found.
 */
export function getAvatarFallback(avatarUrlOrId?: string | null): string {
  if (avatarUrlOrId) {
    for (const [key, fallback] of Object.entries(AVATAR_FALLBACK_MAP)) {
      if (avatarUrlOrId.includes(key)) {
        return fallback;
      }
    }
  }
  return FALLBACK_MEDIA.avatarEmperor;
}

/**
 * Clean onError handler for <img> elements to gracefully swap to a local fallback
 * without looping or showing broken image icons.
 */
export function resolveMediaAssetUrl(url?: string | null): string {
  if (!url || !url.trim()) return FALLBACK_MEDIA.crest;
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return `${R2_ROOMS_BASE_URL}/${trimmed.replace(/^\/+/, '')}`;
}

export function handleImageFallbackError(
  e: React.SyntheticEvent<HTMLImageElement, Event>,
  fallbackSrc: string
): void {
  const img = e.currentTarget as HTMLImageElement & { dataset: Record<string, string | undefined>; src: string };
  if (!img) return;
  if (!img.dataset.fallbackTried) {
    img.dataset.fallbackTried = 'true';
    img.src = fallbackSrc;
  } else if (!img.dataset.crestTried) {
    img.dataset.crestTried = 'true';
    img.src = FALLBACK_MEDIA.crest;
  }
}

