import type { VipTier } from './types';

export type DecorationCategory =
  | 'frame'
  | 'entry'
  | 'bubble'
  | 'mic_wave'
  | 'personal_bg'
  | 'room_bg';

export type AvatarFrameId =
  | 'none'
  | 'royal_gold'
  | 'violet_neon'
  | 'rose_velvet'
  | 'emerald_sultan'
  | 'svip_celestial';

export type EntryEffectId =
  | 'classic'
  | 'vip_gold_carpet'
  | 'phoenix_flame'
  | 'cyber_falcon'
  | 'svip_diamond_portal';

export type ChatBubbleId =
  | 'classic'
  | 'royal_gold'
  | 'neon_violet'
  | 'crimson_silk'
  | 'svip_aurora';

export type MicWaveId =
  | 'classic_gold'
  | 'sonic_cyan'
  | 'neon_magenta'
  | 'flame_aura'
  | 'svip_rainbow';

export type PersonalBgId =
  | 'obsidian_crown'
  | 'purple_palace'
  | 'golden_throne'
  | 'emerald_garden'
  | 'svip_galaxy';

export type RoomThemeId =
  | 'velvet_magenta'
  | 'black_royal_ada'
  | 'velvet_royal_silk'
  | 'velvet_crimson_ember'
  | 'velvet_obsidian_gold'
  | 'velvet_sapphire_aurora'
  | 'imperial_obsidian'
  | 'cyber_neon'
  | 'crimson_palace'
  | 'emerald_oasis';

export interface UserDecorations {
  frame: AvatarFrameId | string;
  entryEffect: EntryEffectId;
  chatBubble: ChatBubbleId;
  micWave: MicWaveId;
  personalBg: PersonalBgId;
  roomTheme: RoomThemeId;
}

export const DEFAULT_USER_DECORATIONS: UserDecorations = {
  frame: 'none',
  entryEffect: 'classic',
  chatBubble: 'classic',
  micWave: 'classic_gold',
  personalBg: 'obsidian_crown',
  roomTheme: 'velvet_magenta',
};

export interface DecorationItem {
  id: string;
  category: DecorationCategory;
  name: string;
  description: string;
  cost: number;
  vipIncluded?: 'vip' | 'svip';
  isAnimated?: boolean;
  badge: string;
  previewGradient: string;
  accentHex: string;
}

export const DECORATION_CATALOG: DecorationItem[] = [
  // Avatar Frames
  {
    id: 'none',
    category: 'frame',
    name: 'Classic Silk Rim',
    description: 'Clean pearl rim around your profile & mic avatar.',
    cost: 0,
    badge: 'Standard',
    previewGradient: 'from-slate-500/40 to-purple-400/40',
    accentHex: '#E9D5FF',
  },
  {
    id: 'royal_gold',
    category: 'frame',
    name: 'Imperial Crown Frame',
    description: 'Polished 24K gold double-bezel with royal crown crest.',
    cost: 50000,
    vipIncluded: 'vip',
    badge: 'VIP Gold',
    previewGradient: 'from-[#FDE047] via-[#D4AF37] to-[#B45309]',
    accentHex: '#F3CF65',
  },
  {
    id: 'violet_neon',
    category: 'frame',
    name: 'Neon Cyber Halo',
    description: 'Electric ultraviolet & cyan cybernetic avatar halo.',
    cost: 30000,
    badge: 'Neon',
    previewGradient: 'from-[#22D3EE] via-[#8B5CF6] to-[#EC4899]',
    accentHex: '#38BDF8',
  },
  {
    id: 'rose_velvet',
    category: 'frame',
    name: 'Velvet Rose Garland',
    description: 'Romantic crimson & pink shimmer bezel for gifting stars.',
    cost: 45000,
    badge: 'CP Star',
    previewGradient: 'from-[#FB7185] via-[#EC4899] to-[#BE123C]',
    accentHex: '#F472B6',
  },
  {
    id: 'emerald_sultan',
    category: 'frame',
    name: 'Emerald Sultan Crest',
    description: 'Regal emerald & champagne border with emerald glow.',
    cost: 75000,
    badge: 'Sultan',
    previewGradient: 'from-[#34D399] via-[#059669] to-[#FBBF24]',
    accentHex: '#34D399',
  },
  {
    id: 'svip_celestial',
    category: 'frame',
    name: 'SVIP Celestial Wings',
    description: 'Animated diamond-gold sovereign wings & prism shimmer.',
    cost: 150000,
    vipIncluded: 'svip',
    badge: 'SVIP',
    previewGradient: 'from-[#FDE68A] via-[#38BDF8] to-[#C084FC]',
    accentHex: '#FDE047',
  },

  // VIP Entry Effects
  {
    id: 'classic',
    category: 'entry',
    name: 'Royal Welcome Pill',
    description: 'Standard room welcome banner when joining a lounge.',
    cost: 0,
    badge: 'Standard',
    previewGradient: 'from-[#DCD767] to-[#A3A13B]',
    accentHex: '#DCD767',
  },
  {
    id: 'vip_gold_carpet',
    category: 'entry',
    name: 'VIP Golden Carpet',
    description: 'Announces your entrance across the stage on a golden banner.',
    cost: 60000,
    vipIncluded: 'vip',
    badge: 'VIP Entry',
    previewGradient: 'from-[#B45309] via-[#F59E0B] to-[#FDE047]',
    accentHex: '#F3CF65',
  },
  {
    id: 'phoenix_flame',
    category: 'entry',
    name: 'Phoenix Fire Chariot',
    description: 'Blazing amber-crimson entrance celebration for everyone in room.',
    cost: 90000,
    badge: 'Legendary',
    previewGradient: 'from-[#DC2626] via-[#F97316] to-[#FACC15]',
    accentHex: '#FB923C',
  },
  {
    id: 'cyber_falcon',
    category: 'entry',
    name: 'Neon Cyber Falcon',
    description: 'High-voltage cyan & magenta entrance arrival flash.',
    cost: 120000,
    badge: 'Cyber',
    previewGradient: 'from-[#06B6D4] via-[#7C3AED] to-[#EC4899]',
    accentHex: '#22D3EE',
  },
  {
    id: 'svip_diamond_portal',
    category: 'entry',
    name: 'SVIP Diamond Sovereign',
    description: 'Full-width diamond aurora entrance showcase with VIP fanfare.',
    cost: 200000,
    vipIncluded: 'svip',
    badge: 'SVIP Entry',
    previewGradient: 'from-[#1D4ED8] via-[#A855F7] to-[#FDE047]',
    accentHex: '#FDE047',
  },

  // Chat Bubble Themes
  {
    id: 'classic',
    category: 'bubble',
    name: 'Midnight Plum',
    description: 'Sleek translucent dark violet message bubble.',
    cost: 0,
    badge: 'Standard',
    previewGradient: 'from-[#1C0D38] to-[#2B1254]',
    accentHex: '#C4B5FD',
  },
  {
    id: 'royal_gold',
    category: 'bubble',
    name: 'Imperial Gold Leaf',
    description: 'Warm obsidian-gold chat bubble with champagne highlights.',
    cost: 35000,
    vipIncluded: 'vip',
    badge: 'VIP Gold',
    previewGradient: 'from-[#422006] via-[#78350F] to-[#451A03]',
    accentHex: '#FDE047',
  },
  {
    id: 'neon_violet',
    category: 'bubble',
    name: 'Electric Violet Glow',
    description: 'Vibrant neon indigo & cyan chat border and tint.',
    cost: 45000,
    badge: 'Neon',
    previewGradient: 'from-[#311068] via-[#4C1D95] to-[#1E1B4B]',
    accentHex: '#67E8F9',
  },
  {
    id: 'crimson_silk',
    category: 'bubble',
    name: 'Velvet Rose Silk',
    description: 'Deep rose velvet bubble crafted for CP & gift leaders.',
    cost: 55000,
    badge: 'Rose',
    previewGradient: 'from-[#4C0519] via-[#881337] to-[#500724]',
    accentHex: '#FDA4AF',
  },
  {
    id: 'svip_aurora',
    category: 'bubble',
    name: 'SVIP Prismatic Aurora',
    description: 'Luminous emerald-violet-gold aurora chat bubble.',
    cost: 120000,
    vipIncluded: 'svip',
    badge: 'SVIP',
    previewGradient: 'from-[#064E3B] via-[#4C1D95] to-[#78350F]',
    accentHex: '#FDE68A',
  },

  // Mic Waves
  {
    id: 'classic_gold',
    category: 'mic_wave',
    name: 'Gold Pulse Ring',
    description: 'Classic golden soundwave ring while speaking on mic.',
    cost: 0,
    badge: 'Standard',
    previewGradient: 'from-[#FDE047] to-[#D4AF37]',
    accentHex: '#FDE047',
  },
  {
    id: 'sonic_cyan',
    category: 'mic_wave',
    name: 'Cyan Sonic Ripple',
    description: 'Dual expanding cyan voice waves around your mic seat.',
    cost: 25000,
    badge: 'Sonic',
    previewGradient: 'from-[#22D3EE] to-[#0284C7]',
    accentHex: '#22D3EE',
  },
  {
    id: 'neon_magenta',
    category: 'mic_wave',
    name: 'Magenta Neon Wave',
    description: 'Pulsing pink-violet nightclub wave rings.',
    cost: 40000,
    badge: 'Party',
    previewGradient: 'from-[#F472B6] to-[#9333EA]',
    accentHex: '#F472B6',
  },
  {
    id: 'flame_aura',
    category: 'mic_wave',
    name: 'Solar Flame Aura',
    description: 'Fiery amber-crimson energy rings on every word.',
    cost: 65000,
    vipIncluded: 'vip',
    badge: 'VIP Flame',
    previewGradient: 'from-[#FB923C] to-[#DC2626]',
    accentHex: '#FB923C',
  },
  {
    id: 'svip_rainbow',
    category: 'mic_wave',
    name: 'SVIP Imperial Halo',
    description: 'Multi-layered diamond-gold-cyan sovereign mic wave.',
    cost: 110000,
    vipIncluded: 'svip',
    badge: 'SVIP Wave',
    previewGradient: 'from-[#FDE047] via-[#38BDF8] to-[#EC4899]',
    accentHex: '#FDE047',
  },

  // Personal Backgrounds
  {
    id: 'obsidian_crown',
    category: 'personal_bg',
    name: 'Obsidian Royal Velvet',
    description: 'Signature dark velvet & gold backdrop on your Personal Page.',
    cost: 0,
    badge: 'Standard',
    previewGradient: 'from-[#1D1238] via-[#120B24] to-[#09080D]',
    accentHex: '#D4AF37',
  },
  {
    id: 'purple_palace',
    category: 'personal_bg',
    name: 'Twilight Purple Palace',
    description: 'Luminous magenta-indigo gradient cover for your profile.',
    cost: 30000,
    badge: 'Royal',
    previewGradient: 'from-[#6D28D9] via-[#701A75] to-[#1E1B4B]',
    accentHex: '#E879F9',
  },
  {
    id: 'golden_throne',
    category: 'personal_bg',
    name: 'Golden Throne Hall',
    description: 'Rich bronze & imperial gold personal showcase banner.',
    cost: 60000,
    vipIncluded: 'vip',
    badge: 'VIP Gold',
    previewGradient: 'from-[#78350F] via-[#451A03] to-[#1C102B]',
    accentHex: '#F3CF65',
  },
  {
    id: 'emerald_garden',
    category: 'personal_bg',
    name: 'Emerald Imperial Oasis',
    description: 'Deep emerald & midnight teal luxury personal card.',
    cost: 80000,
    badge: 'Oasis',
    previewGradient: 'from-[#065F46] via-[#134E4A] to-[#0F172A]',
    accentHex: '#34D399',
  },
  {
    id: 'svip_galaxy',
    category: 'personal_bg',
    name: 'SVIP Celestial Galaxy',
    description: 'Cosmic sapphire, aurora violet & star-gold Personal Page.',
    cost: 140000,
    vipIncluded: 'svip',
    badge: 'SVIP',
    previewGradient: 'from-[#1E3A8A] via-[#6D28D9] to-[#831843]',
    accentHex: '#67E8F9',
  },

  // Room Stage Backgrounds / Themes
  {
    id: 'velvet_magenta',
    category: 'room_bg',
    name: 'Royal Magenta Lounge',
    description: 'Signature violet-magenta room backdrop with geometric shards.',
    cost: 0,
    badge: 'Classic',
    previewGradient: 'from-[#6D1F86] via-[#48176C] to-[#170A38]',
    accentHex: '#E879F9',
  },
  {
    id: 'black_royal_ada',
    category: 'room_bg',
    name: 'Black Royal Ada',
    description: 'Sleek pitch-black obsidian luxury lounge with golden edge aura.',
    cost: 0,
    badge: 'Black Ada',
    previewGradient: 'from-[#18181B] via-[#09090B] to-[#000000]',
    accentHex: '#F3CF65',
  },
  {
    id: 'velvet_royal_silk',
    category: 'room_bg',
    name: 'Royal Plum Velvet',
    description: 'Flowing animated plum velvet silk waves with champagne gold luster.',
    cost: 0,
    isAnimated: true,
    badge: 'Animated Velvet',
    previewGradient: 'from-[#7E22CE] via-[#4C1D95] to-[#1A0833]',
    accentHex: '#F3CF65',
  },
  {
    id: 'velvet_crimson_ember',
    category: 'room_bg',
    name: 'Crimson Silk Velvet',
    description: 'Animated ruby-crimson velvet folds drifting across warm burgundy.',
    cost: 50000,
    vipIncluded: 'vip',
    isAnimated: true,
    badge: 'VIP Velvet',
    previewGradient: 'from-[#BE123C] via-[#7F1D1D] to-[#1C0616]',
    accentHex: '#FDA4AF',
  },
  {
    id: 'velvet_obsidian_gold',
    category: 'room_bg',
    name: 'Obsidian Gold Velvet',
    description: 'Deep black velvet stage washed in slow-moving 24K molten gold shimmer.',
    cost: 75000,
    vipIncluded: 'vip',
    isAnimated: true,
    badge: 'VIP Velvet',
    previewGradient: 'from-[#78350F] via-[#1C140E] to-[#050507]',
    accentHex: '#FDE047',
  },
  {
    id: 'velvet_sapphire_aurora',
    category: 'room_bg',
    name: 'Sapphire Aurora Velvet',
    description: 'Luminous animated royal sapphire and violet silk mist for SVIP stages.',
    cost: 120000,
    vipIncluded: 'svip',
    isAnimated: true,
    badge: 'SVIP Velvet',
    previewGradient: 'from-[#1D4ED8] via-[#6D28D9] to-[#080B24]',
    accentHex: '#67E8F9',
  },
  {
    id: 'imperial_obsidian',
    category: 'room_bg',
    name: 'Imperial Obsidian Gold',
    description: 'Deep obsidian night stage illuminated by warm gold.',
    cost: 40000,
    vipIncluded: 'vip',
    badge: 'VIP Room',
    previewGradient: 'from-[#451A03] via-[#1E132B] to-[#09080D]',
    accentHex: '#F3CF65',
  },
  {
    id: 'cyber_neon',
    category: 'room_bg',
    name: 'Cyber Midnight Sapphire',
    description: 'Electric sapphire & ultraviolet concert hall vibe.',
    cost: 60000,
    badge: 'Cyber',
    previewGradient: 'from-[#0F3460] via-[#3B0764] to-[#09081C]',
    accentHex: '#38BDF8',
  },
  {
    id: 'crimson_palace',
    category: 'room_bg',
    name: 'Crimson Velvet Palace',
    description: 'Rich ruby crimson & royal plum evening lounge.',
    cost: 85000,
    badge: 'Ruby',
    previewGradient: 'from-[#7F1D1D] via-[#4C0519] to-[#180826]',
    accentHex: '#FB7185',
  },
  {
    id: 'emerald_oasis',
    category: 'room_bg',
    name: 'Emerald Sultan Lounge',
    description: 'Regal emerald & deep indigo sanctuary backdrop.',
    cost: 100000,
    vipIncluded: 'svip',
    badge: 'SVIP Room',
    previewGradient: 'from-[#064E3B] via-[#1E1B4B] to-[#09081A]',
    accentHex: '#34D399',
  },
];

export const DEFAULT_UNLOCKED_DECORATION_IDS: string[] = DECORATION_CATALOG.filter(
  (d) => d.cost === 0
).map((d) => `${d.category}:${d.id}`);

export function makeDecorationKey(category: DecorationCategory, id: string): string {
  return `${category}:${id}`;
}

export function isDecorationUnlockedForUser(
  item: DecorationItem,
  unlockedKeys: string[],
  vipTier: VipTier,
  role: string
): boolean {
  if (item.cost === 0) return true;
  if (role === 'super_admin') return true;
  if (item.vipIncluded === 'vip' && (vipTier === 'vip' || vipTier === 'svip')) return true;
  if (item.vipIncluded === 'svip' && vipTier === 'svip') return true;
  return unlockedKeys.includes(makeDecorationKey(item.category, item.id));
}

export function getRoomThemeBgClass(themeId?: RoomThemeId | string): string {
  switch (themeId) {
    case 'black_royal_ada':
      return 'bg-[radial-gradient(circle_at_50%_0%,#1D1810_0%,#0B0B0F_38%,#050507_75%,#020203_100%)]';
    case 'velvet_royal_silk':
      return 'bg-[#17092E]';
    case 'velvet_crimson_ember':
      return 'bg-[#1B0612]';
    case 'velvet_obsidian_gold':
      return 'bg-[#08070B]';
    case 'velvet_sapphire_aurora':
      return 'bg-[#090E29]';
    case 'imperial_obsidian':
      return 'bg-[radial-gradient(circle_at_30%_12%,#58350B_0%,#24152E_42%,#120B1C_78%,#09080D_100%)]';
    case 'cyber_neon':
      return 'bg-[radial-gradient(circle_at_30%_12%,#164E63_0%,#2E1065_42%,#170B3B_78%,#08061A_100%)]';
    case 'crimson_palace':
      return 'bg-[radial-gradient(circle_at_30%_12%,#881337_0%,#4A0D3A_42%,#240B2F_78%,#11051D_100%)]';
    case 'emerald_oasis':
      return 'bg-[radial-gradient(circle_at_30%_12%,#065F46_0%,#1E1B4B_45%,#110B2E_80%,#090814_100%)]';
    case 'velvet_magenta':
    default:
      return 'bg-[radial-gradient(circle_at_30%_12%,#6D1F86_0%,#48176C_38%,#2A1054_74%,#170A38_100%)]';
  }
}

export interface VelvetGradientLayers {
  isAnimated: boolean;
  primaryOrb: string;
  secondaryOrb: string;
  sheenGradient: string;
}

export function getRoomVelvetLayers(themeId?: RoomThemeId | string): VelvetGradientLayers | null {
  switch (themeId) {
    case 'velvet_royal_silk':
      return {
        isAnimated: true,
        primaryOrb:
          'radial-gradient(circle at 30% 25%, rgba(192, 38, 211, 0.56) 0%, rgba(109, 40, 217, 0.34) 45%, transparent 74%)',
        secondaryOrb:
          'radial-gradient(circle at 75% 75%, rgba(212, 175, 55, 0.32) 0%, rgba(76, 29, 149, 0.48) 48%, transparent 76%)',
        sheenGradient:
          'linear-gradient(110deg, transparent 20%, rgba(253, 224, 71, 0.14) 50%, transparent 80%)',
      };
    case 'velvet_crimson_ember':
      return {
        isAnimated: true,
        primaryOrb:
          'radial-gradient(circle at 28% 22%, rgba(225, 29, 72, 0.58) 0%, rgba(136, 19, 55, 0.38) 46%, transparent 74%)',
        secondaryOrb:
          'radial-gradient(circle at 74% 76%, rgba(245, 158, 11, 0.28) 0%, rgba(88, 28, 135, 0.38) 48%, transparent 76%)',
        sheenGradient:
          'linear-gradient(115deg, transparent 22%, rgba(251, 113, 133, 0.18) 50%, transparent 78%)',
      };
    case 'velvet_obsidian_gold':
      return {
        isAnimated: true,
        primaryOrb:
          'radial-gradient(circle at 32% 24%, rgba(212, 175, 55, 0.34) 0%, rgba(120, 53, 15, 0.32) 44%, transparent 74%)',
        secondaryOrb:
          'radial-gradient(circle at 72% 76%, rgba(253, 224, 71, 0.22) 0%, rgba(39, 39, 42, 0.55) 52%, transparent 78%)',
        sheenGradient:
          'linear-gradient(110deg, transparent 24%, rgba(253, 224, 71, 0.16) 50%, transparent 76%)',
      };
    case 'velvet_sapphire_aurora':
      return {
        isAnimated: true,
        primaryOrb:
          'radial-gradient(circle at 28% 24%, rgba(56, 189, 248, 0.42) 0%, rgba(37, 99, 235, 0.38) 45%, transparent 75%)',
        secondaryOrb:
          'radial-gradient(circle at 75% 74%, rgba(168, 85, 247, 0.46) 0%, rgba(30, 27, 75, 0.52) 48%, transparent 76%)',
        sheenGradient:
          'linear-gradient(112deg, transparent 20%, rgba(103, 232, 249, 0.18) 50%, transparent 80%)',
      };
    default:
      return null;
  }
}

export function getPersonalBgClass(bgId?: PersonalBgId | string): string {
  switch (bgId) {
    case 'purple_palace':
      return 'bg-gradient-to-br from-[#5B21B6] via-[#701A75] to-[#1E1B4B] border-[#E879F9]/45';
    case 'golden_throne':
      return 'bg-gradient-to-br from-[#6B3709] via-[#3A1E08] to-[#180E27] border-[#F3CF65]/55';
    case 'emerald_garden':
      return 'bg-gradient-to-br from-[#065F46] via-[#0F4C46] to-[#0D1426] border-[#34D399]/45';
    case 'svip_galaxy':
      return 'bg-gradient-to-br from-[#1E3A8A] via-[#5B21B6] to-[#701A75] border-[#67E8F9]/60';
    case 'obsidian_crown':
    default:
      return 'bg-gradient-to-br from-[#1E1438] via-[#130F1F] to-[#09080D] border-[#D4AF37]/30';
  }
}

export function getChatBubbleClass(bubbleId?: ChatBubbleId | string): string {
  switch (bubbleId) {
    case 'royal_gold':
      return 'bg-gradient-to-r from-[#4B2706]/90 to-[#2E1608]/90 border border-[#F3CF65]/55 text-[#FEF3C7]';
    case 'neon_violet':
      return 'bg-gradient-to-r from-[#2E1065]/90 to-[#1E1B4B]/90 border border-[#38BDF8]/55 text-[#E0F2FE]';
    case 'crimson_silk':
      return 'bg-gradient-to-r from-[#500724]/90 to-[#3B0726]/90 border border-[#FB7185]/55 text-[#FFE4E6]';
    case 'svip_aurora':
      return 'bg-gradient-to-r from-[#064E3B]/85 via-[#4C1D95]/85 to-[#78350F]/85 border border-[#FDE68A]/70 text-white shadow-[0_0_12px_rgba(253,224,71,0.22)]';
    case 'classic':
    default:
      return 'bg-[#1C0D38]/78 border border-white/10 text-white';
  }
}

export function getMicWaveRingClass(waveId?: MicWaveId | string): string {
  switch (waveId) {
    case 'sonic_cyan':
      return 'border-[#22D3EE] shadow-[0_0_18px_rgba(34,211,238,0.65)]';
    case 'neon_magenta':
      return 'border-[#F472B6] shadow-[0_0_18px_rgba(244,114,182,0.65)]';
    case 'flame_aura':
      return 'border-[#FB923C] shadow-[0_0_20px_rgba(251,146,60,0.7)]';
    case 'svip_rainbow':
      return 'border-[#FDE047] shadow-[0_0_22px_rgba(56,189,248,0.75)]';
    case 'classic_gold':
    default:
      return 'border-[#FDE047] shadow-[0_0_16px_rgba(253,224,71,0.55)]';
  }
}

export function getEntryEffectConfig(effectId?: EntryEffectId | string, vipTier?: VipTier) {
  const effective =
    effectId && effectId !== 'classic'
      ? effectId
      : vipTier === 'svip'
        ? 'svip_diamond_portal'
        : vipTier === 'vip'
          ? 'vip_gold_carpet'
          : 'classic';

  switch (effective) {
    case 'svip_diamond_portal':
      return {
        id: effective,
        title: 'SVIP SOVEREIGN ARRIVAL',
        emoji: '💎👑',
        bannerClass:
          'bg-gradient-to-r from-[#1E3A8A]/95 via-[#7C3AED]/95 to-[#B45309]/95 border-2 border-[#FDE047] text-white shadow-[0_0_28px_rgba(253,224,71,0.55)]',
        pillClass:
          'bg-gradient-to-r from-[#FDE047] via-[#38BDF8] to-[#C084FC] border border-white text-[#09080D] font-bold',
      };
    case 'cyber_falcon':
      return {
        id: effective,
        title: 'CYBER FALCON ENTRY',
        emoji: '⚡🦅',
        bannerClass:
          'bg-gradient-to-r from-[#0891B2]/95 via-[#6D28D9]/95 to-[#BE185D]/95 border border-[#67E8F9] text-white shadow-[0_0_24px_rgba(34,211,238,0.5)]',
        pillClass:
          'bg-gradient-to-r from-[#22D3EE] to-[#A855F7] border border-white/60 text-white font-bold',
      };
    case 'phoenix_flame':
      return {
        id: effective,
        title: 'PHOENIX CHARIOT ENTRY',
        emoji: '🔥🦅',
        bannerClass:
          'bg-gradient-to-r from-[#991B1B]/95 via-[#EA580C]/95 to-[#CA8A04]/95 border border-[#FDE047] text-white shadow-[0_0_24px_rgba(251,146,60,0.5)]',
        pillClass:
          'bg-gradient-to-r from-[#F97316] to-[#FACC15] border border-white/60 text-[#09080D] font-bold',
      };
    case 'vip_gold_carpet':
      return {
        id: effective,
        title: 'VIP GOLDEN CARPET',
        emoji: '✨👑',
        bannerClass:
          'bg-gradient-to-r from-[#78350F]/95 via-[#B45309]/95 to-[#4C1D95]/95 border border-[#F3CF65] text-[#FEF3C7] shadow-[0_0_22px_rgba(243,207,101,0.45)]',
        pillClass:
          'bg-gradient-to-r from-[#FDE047] to-[#D4AF37] border border-white/50 text-[#09080D] font-bold',
      };
    case 'classic':
    default:
      return {
        id: 'classic',
        title: 'ROYAL ARRIVAL',
        emoji: '✨',
        bannerClass: '',
        pillClass:
          'bg-gradient-to-r from-[#DCD767]/95 to-[#C4C146]/90 border border-white/35 text-[#FAF8EC]',
      };
  }
}
