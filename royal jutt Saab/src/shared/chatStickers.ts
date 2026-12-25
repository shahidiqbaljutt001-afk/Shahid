export interface RoyalStickerItem {
  id: string;
  label: string;
  emoji: string;
  accent: string;
}

export const ROYAL_EMOJIS: string[] = [
  '😀', '😂', '😍', '🥰', '😘', '😎', '🤩', '🥳',
  '🔥', '❤️', '💜', '💛', '💖', '👑', '💎', '✨',
  '🌹', '🎉', '🙌', '👏', '🤝', '🙏', '💯', '🎵',
  '🎤', '🎬', '📸', '🎁', '🏆', '⚡', '🌙', '🌟',
  '😊', '😉', '🥺', '😅', '🤗', '😇', '💫', '🫶',
];

export const ROYAL_STICKERS: RoyalStickerItem[] = [
  { id: 'crown_salute', label: 'Royal Crown', emoji: '👑', accent: 'from-[#FCD34D] to-[#D4AF37]' },
  { id: 'heart_burst', label: 'Royal Love', emoji: '💖', accent: 'from-[#F472B6] to-[#EC4899]' },
  { id: 'diamond_vip', label: 'VIP Diamond', emoji: '💎', accent: 'from-[#60A5FA] to-[#7C3AED]' },
  { id: 'fire_hype', label: 'On Fire', emoji: '🔥', accent: 'from-[#FB923C] to-[#EF4444]' },
  { id: 'rose_gift', label: 'Velvet Rose', emoji: '🌹', accent: 'from-[#FB7185] to-[#BE123C]' },
  { id: 'party_cheers', label: 'Celebrate', emoji: '🥳', accent: 'from-[#FDE047] to-[#A855F7]' },
  { id: 'star_applause', label: 'Bravo', emoji: '👏', accent: 'from-[#34D399] to-[#059669]' },
  { id: 'rocket_boom', label: 'Respect', emoji: '🚀', accent: 'from-[#A78BFA] to-[#4F46E5]' },
  { id: 'falcon_wing', label: 'Golden Falcon', emoji: '🦅', accent: 'from-[#F59E0B] to-[#B45309]' },
  { id: 'mic_star', label: 'Sing Star', emoji: '🎤', accent: 'from-[#E879F9] to-[#9333EA]' },
  { id: 'trophy_win', label: 'Champion', emoji: '🏆', accent: 'from-[#FACC15] to-[#D97706]' },
  { id: 'royal_hug', label: 'Sending Love', emoji: '🫶', accent: 'from-[#F9A8D4] to-[#A855F7]' },
];

export function getStickerById(id: string | null | undefined): RoyalStickerItem | null {
  if (!id) return null;
  return ROYAL_STICKERS.find((s) => s.id === id) || null;
}
