import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Coins, Crown, Gift, Palette, Sparkles, Trophy, Waves, X } from 'lucide-react';
import {
  DECORATION_CATALOG,
  DEFAULT_USER_DECORATIONS,
  getChatBubbleClass,
  getEntryEffectConfig,
  getMicWaveRingClass,
  getPersonalBgClass,
  getRoomThemeBgClass,
} from '../shared/decorations';
import { ROLE_LABELS, type PublicUser, type UserProfile } from '../shared/types';
import {
  DEFAULT_PROGRESSION_SETTINGS,
  computeLevelProgress,
  type ProgressionSettings,
} from '../shared/levels';
import { fetchProgressionConfigApi } from '../services/api';
import { AvatarWithFrame } from './AvatarWithFrame';
import { LevelBadge, ThreeLevelsShowcase } from './LevelBadges';

interface PersonalPageModalProps {
  member: PublicUser | UserProfile;
  isSelf: boolean;
  onClose: () => void;
  onSendGift?: () => void;
  onOpenWardrobe?: () => void;
}

function findDecorationLabel(category: string, id?: string): string {
  const item = DECORATION_CATALOG.find((d) => d.category === category && d.id === id);
  return item?.name || 'Classic';
}

export const PersonalPageModal: React.FC<PersonalPageModalProps> = ({
  member,
  isSelf,
  onClose,
  onSendGift,
  onOpenWardrobe,
}) => {
  const [progSettings, setProgSettings] = useState<ProgressionSettings>(DEFAULT_PROGRESSION_SETTINGS);

  useEffect(() => {
    let mounted = true;
    fetchProgressionConfigApi()
      .then((res) => {
        if (mounted && res?.config) setProgSettings(res.config);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const dec = { ...DEFAULT_USER_DECORATIONS, ...(member.decorations || {}) };
  const bgClass = getPersonalBgClass(dec.personalBg);
  const bubbleClass = getChatBubbleClass(dec.chatBubble);
  const waveClass = getMicWaveRingClass(dec.micWave);
  const entryCfg = getEntryEffectConfig(dec.entryEffect, member.vipTier);
  const roomBgClass = getRoomThemeBgClass(dec.roomTheme);

  const idLvl = member.idLevel ?? computeLevelProgress('id', member.xp ?? 0, progSettings).level;
  const giftLvl = member.giftingLevel ?? computeLevelProgress('gift', member.giftingXp ?? 0, progSettings).level;
  const gameLvl = member.gameLevel ?? computeLevelProgress('game', member.gameXp ?? 0, progSettings).level;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border shadow-2xl text-white ${bgClass}`}
      >
        {/* Top Cover Header */}
        <div className="relative p-5 sm:p-6 pb-4 border-b border-white/10">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Personal Page"
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pr-10">
            <AvatarWithFrame
              avatarUrl={member.avatarUrl}
              displayName={member.displayName}
              frameId={dec.frame}
              frameMeta={member.activeFrameMeta}
              micWaveId={dec.micWave}
              speaking
              size="xl"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F3CF65] truncate">
                  {member.displayName}
                </h2>
                {member.vipTier !== 'none' && (
                  <span className="px-2 py-0.5 rounded bg-[#D4AF37] text-[#09080D] text-[10px] font-bold uppercase inline-flex items-center gap-1">
                    <Crown className="w-3 h-3" />
                    {member.vipTier.toUpperCase()}
                  </span>
                )}
              </div>
              <div className="text-xs text-[#D6CEE8]">
                @{member.username} · {ROLE_LABELS[member.role]}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <LevelBadge type="id" level={idLvl} size="sm" showLabel />
                <LevelBadge type="gift" level={giftLvl} size="sm" showLabel />
                <LevelBadge type="game" level={gameLvl} size="sm" showLabel />
              </div>
              {member.bio && (
                <p className="text-xs text-[#E6DFF5]/90 leading-relaxed pt-1">{member.bio}</p>
              )}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4 bg-[#09080D]/45 backdrop-blur-sm">
          {/* Stats */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-xl bg-black/40 border border-[#D4AF37]/25 text-center">
              <Coins className="w-4 h-4 text-[#F3CF65] mx-auto mb-1" />
              <div className="text-xs sm:text-sm font-mono-num font-bold text-[#F3CF65]">
                {member.coins.toLocaleString()}
              </div>
              <div className="text-[10px] text-[#B6ACC8]">Royal Coins</div>
            </div>
            <div className="p-3 rounded-xl bg-black/40 border border-white/10 text-center">
              <Trophy className="w-4 h-4 text-[#C4B5FD] mx-auto mb-1" />
              <div className="text-xs sm:text-sm font-mono-num font-bold text-white">
                {member.wins.toLocaleString()}
              </div>
              <div className="text-[10px] text-[#B6ACC8]">Game Wins</div>
            </div>
            <div className="p-3 rounded-xl bg-black/40 border border-white/10 text-center">
              <Gift className="w-4 h-4 text-rose-300 mx-auto mb-1" />
              <div className="text-xs sm:text-sm font-mono-num font-bold text-white">
                {member.giftsReceivedValue.toLocaleString()}
              </div>
              <div className="text-[10px] text-[#B6ACC8]">Gifts Value</div>
            </div>
          </div>

          {/* 3 Independent Level Systems (1-100) */}
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-[#F3CF65] flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" /> Royal Level Progress (1–100)
            </div>
            <ThreeLevelsShowcase
              idXp={member.xp ?? 0}
              giftingXp={member.giftingXp ?? 0}
              gameXp={member.gameXp ?? 0}
              settings={progSettings}
              compact
            />
          </div>

          {/* Active Decorations Preview */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#F3CF65] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Personal Decoration Showcase
            </div>

            {/* VIP Entry Preview Pill */}
            <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#B6ACC8]">
                <span>VIP Entry Effect</span>
                <span className="text-white font-semibold">{findDecorationLabel('entry', dec.entryEffect)}</span>
              </div>
              <div className={`px-3 py-1.5 rounded-full text-xs inline-flex items-center gap-1.5 ${entryCfg.pillClass}`}>
                <span>{entryCfg.emoji}</span>
                <span>Welcome {member.displayName} into the room</span>
              </div>
            </div>

            {/* Chat Bubble Preview */}
            <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#B6ACC8]">
                <span>Chat Bubble Theme</span>
                <span className="text-white font-semibold">{findDecorationLabel('bubble', dec.chatBubble)}</span>
              </div>
              <div className={`px-3 py-2 rounded-xl text-xs ${bubbleClass}`}>
                <span className="font-bold text-[#F3CF65] mr-1.5">{member.displayName}:</span>
                <span>Greetings from the Royal Jutt lounge!</span>
              </div>
            </div>

            {/* Frame, Mic Wave & Room Background Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="p-2.5 rounded-xl bg-black/35 border border-white/10">
                <div className="text-[10px] text-[#B6ACC8]">Avatar Frame</div>
                <div className="text-xs font-semibold text-white truncate mt-0.5">
                  {member.activeFrameMeta?.name || findDecorationLabel('frame', dec.frame)}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-black/35 border border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] text-[#B6ACC8]">Mic Wave</div>
                  <div className="text-xs font-semibold text-white truncate mt-0.5">
                    {findDecorationLabel('mic_wave', dec.micWave)}
                  </div>
                </div>
                <span className={`w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center ${waveClass}`}>
                  <Waves className="w-3 h-3" />
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-black/35 border border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] text-[#B6ACC8]">Room Theme</div>
                  <div className="text-xs font-semibold text-white truncate mt-0.5">
                    {findDecorationLabel('room_bg', dec.roomTheme)}
                  </div>
                </div>
                <span className={`w-5 h-5 rounded-md border border-white/30 shrink-0 ${roomBgClass}`} />
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-2 pt-1">
            {onSendGift && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSendGift();
                }}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Gift className="w-4 h-4" /> Send Royal Gift
              </button>
            )}
            {isSelf && onOpenWardrobe && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWardrobe();
                }}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Palette className="w-4 h-4" /> Customize Decorations
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
