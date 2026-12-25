import React from 'react';
import { Crown, Gamepad2, Gift, Sparkles, Trophy } from 'lucide-react';
import {
  DEFAULT_PROGRESSION_SETTINGS,
  computeLevelProgress,
  type LevelSystemType,
  type ProgressionSettings,
} from '../shared/levels';

const LEVEL_THEME: Record<
  LevelSystemType,
  {
    label: string;
    shortLabel: string;
    subtitle: string;
    howToEarn: string;
    barClass: string;
    cardClass: string;
    badgeClass: (level: number) => string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  id: {
    label: 'User ID Level',
    shortLabel: 'ID',
    subtitle: 'Account Prestige (Lv.1–100)',
    howToEarn: 'Earn from daily login tribute, room chat activity, sending gifts & completing games.',
    barClass: 'from-[#8B5CF6] via-[#C084FC] to-[#F3CF65]',
    cardClass: 'bg-[#1D0F38]/90 border-[#A855F7]/40',
    badgeClass: (level) =>
      level >= 70
        ? 'bg-gradient-to-r from-[#D4AF37] via-[#FDE68A] to-[#9333EA] text-[#09080D] border-[#FDE68A]/80 shadow-[0_0_8px_rgba(243,207,101,0.45)]'
        : level >= 30
          ? 'bg-gradient-to-r from-[#7C3AED] to-[#D4AF37] text-white border-[#F3CF65]/60'
          : 'bg-gradient-to-r from-[#6D28D9] to-[#9333EA] text-white border-[#C4B5FD]/45',
    Icon: Crown,
  },
  gift: {
    label: 'Gifting Level',
    shortLabel: 'G',
    subtitle: 'Royal Generosity (Lv.1–100)',
    howToEarn: 'Earn Gifting XP every time you send valid gifts. CP, Lucky & Combo gifts earn bonus XP.',
    barClass: 'from-[#EC4899] via-[#F472B6] to-[#FDE047]',
    cardClass: 'bg-[#2A0E2D]/90 border-[#EC4899]/40',
    badgeClass: (level) =>
      level >= 70
        ? 'bg-gradient-to-r from-[#F43F5E] via-[#FDE047] to-[#EC4899] text-[#09080D] border-[#FDE68A]/85 shadow-[0_0_8px_rgba(244,63,94,0.5)]'
        : level >= 30
          ? 'bg-gradient-to-r from-[#DB2777] to-[#F59E0B] text-white border-[#F9A8D4]/65'
          : 'bg-gradient-to-r from-[#BE185D] to-[#EC4899] text-white border-[#F9A8D4]/45',
    Icon: Gift,
  },
  game: {
    label: 'Game Level',
    shortLabel: 'GM',
    subtitle: 'Arena Mastery (Lv.1–100)',
    howToEarn: 'Earn Game XP from playing rounds, winning matches & big arena payouts.',
    barClass: 'from-[#10B981] via-[#22D3EE] to-[#F3CF65]',
    cardClass: 'bg-[#0B2229]/90 border-[#10B981]/40',
    badgeClass: (level) =>
      level >= 70
        ? 'bg-gradient-to-r from-[#10B981] via-[#22D3EE] to-[#FDE68A] text-[#09080D] border-[#6EE7B7]/90 shadow-[0_0_8px_rgba(34,211,238,0.45)]'
        : level >= 30
          ? 'bg-gradient-to-r from-[#059669] to-[#0891B2] text-white border-[#67E8F9]/60'
          : 'bg-gradient-to-r from-[#047857] to-[#0EA5E9] text-white border-[#6EE7B7]/45',
    Icon: Gamepad2,
  },
};

export interface LevelBadgeProps {
  type: LevelSystemType;
  level?: number;
  size?: 'xs' | 'sm' | 'md';
  showLabel?: boolean;
  className?: string;
}

export const LevelBadge: React.FC<LevelBadgeProps> = ({
  type,
  level = 1,
  size = 'xs',
  showLabel = false,
  className = '',
}) => {
  const safeLevel = Math.min(100, Math.max(1, Math.floor(level || 1)));
  const theme = LEVEL_THEME[type];
  const Icon = theme.Icon;
  const sizeClass =
    size === 'md'
      ? 'px-2.5 py-1 text-xs gap-1.5 rounded-lg'
      : size === 'sm'
        ? 'px-1.5 py-[2px] text-[10px] gap-1 rounded-md'
        : 'px-1 py-[1px] text-[8.5px] gap-0.5 rounded-[5px]';
  const iconClass =
    size === 'md' ? 'w-3.5 h-3.5' : size === 'sm' ? 'w-2.5 h-2.5' : 'w-2 h-2';

  return (
    <span
      title={`${theme.label} ${safeLevel}`}
      className={`inline-flex items-center font-black font-mono-num leading-none border shrink-0 whitespace-nowrap ${theme.badgeClass(safeLevel)} ${sizeClass} ${className}`}
    >
      <Icon className={`${iconClass} shrink-0`} />
      <span>
        {showLabel ? `${theme.shortLabel} ` : ''}Lv.{safeLevel}
      </span>
    </span>
  );
};

export interface LevelProgressCardProps {
  type: LevelSystemType;
  totalXp: number;
  settings?: ProgressionSettings;
  compact?: boolean;
}

export const LevelProgressCard: React.FC<LevelProgressCardProps> = ({
  type,
  totalXp,
  settings = DEFAULT_PROGRESSION_SETTINGS,
  compact = false,
}) => {
  const theme = LEVEL_THEME[type];
  const Icon = theme.Icon;
  const progress = computeLevelProgress(type, totalXp, settings);

  return (
    <div className={`rounded-2xl border ${theme.cardClass} ${compact ? 'p-3 space-y-2' : 'p-4 space-y-2.5'}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${theme.badgeClass(progress.level)}`}
          >
            {type === 'game' && progress.level >= 50 ? (
              <Trophy className="w-4 h-4" />
            ) : (
              <Icon className="w-4 h-4" />
            )}
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-white truncate flex items-center gap-1.5">
              <span>{theme.label}</span>
              <span className="text-[10px] font-semibold text-[#FDE68A]/90 truncate">
                {progress.tierTitle}
              </span>
            </div>
            {!compact && (
              <div className="text-[10px] text-white/60">{theme.subtitle}</div>
            )}
          </div>
        </div>
        <LevelBadge type={type} level={progress.level} size="sm" />
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] font-mono-num text-white/85">
          <span>
            {progress.isMaxLevel
              ? `Total XP: ${progress.totalXp.toLocaleString()}`
              : `${progress.xpIntoLevel.toLocaleString()} / ${progress.xpRequiredForNext.toLocaleString()} XP`}
          </span>
          <span className="font-bold text-[#F3CF65]">
            {progress.isMaxLevel
              ? 'MAX LV.100'
              : `${progress.progressPct}% → Lv.${progress.level + 1}`}
          </span>
        </div>
        <div className="h-2.5 rounded-full bg-black/50 overflow-hidden border border-white/10">
          <div
            className={`h-full rounded-full bg-gradient-to-r ${theme.barClass} transition-all duration-500`}
            style={{ width: `${Math.max(progress.totalXp > 0 ? 3 : 0, progress.progressPct)}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] text-white/55 font-mono-num">
          <span>Total: {progress.totalXp.toLocaleString()} XP</span>
          {!progress.isMaxLevel && (
            <span>Need {progress.xpRemaining.toLocaleString()} XP</span>
          )}
        </div>
      </div>

      {!compact && (
        <p className="text-[10px] text-white/65 leading-relaxed flex items-start gap-1.5">
          <Sparkles className="w-3 h-3 text-[#F3CF65] shrink-0 mt-0.5" />
          <span>{theme.howToEarn}</span>
        </p>
      )}
    </div>
  );
};

export interface ThreeLevelsShowcaseProps {
  idXp: number;
  giftingXp: number;
  gameXp: number;
  settings?: ProgressionSettings;
  compact?: boolean;
}

export const ThreeLevelsShowcase: React.FC<ThreeLevelsShowcaseProps> = ({
  idXp,
  giftingXp,
  gameXp,
  settings = DEFAULT_PROGRESSION_SETTINGS,
  compact = false,
}) => {
  return (
    <div className="space-y-2.5">
      <LevelProgressCard type="id" totalXp={idXp} settings={settings} compact={compact} />
      <LevelProgressCard type="gift" totalXp={giftingXp} settings={settings} compact={compact} />
      <LevelProgressCard type="game" totalXp={gameXp} settings={settings} compact={compact} />
    </div>
  );
};
