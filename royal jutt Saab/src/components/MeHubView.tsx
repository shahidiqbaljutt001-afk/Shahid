import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Backpack,
  ChevronRight,
  Coins,
  Copy,
  Crown,
  Edit3,
  Gamepad2,
  Gift,
  Heart,
  Headphones,
  Home,
  Settings,
  Shield,
  Store,
  Trophy,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { SocialSummary, UserProfile } from '../shared/types';
import { AvatarWithFrame } from './AvatarWithFrame';
import { DEFAULT_USER_DECORATIONS } from '../shared/decorations';
import {
  DEFAULT_PROGRESSION_SETTINGS,
  computeLevelProgress,
  type ProgressionSettings,
} from '../shared/levels';
import { fetchProgressionConfigApi } from '../services/api';
import { LevelBadge, ThreeLevelsShowcase } from './LevelBadges';
import { VipTierHubModal } from './VipTierHubModal';

const VIP_BANNER_IMG = '/src/assets/images/vip_banner_purple_1797640176913.jpg';
const SVIP_BANNER_IMG = '/src/assets/images/svip_banner_gold_1797640177320.jpg';

interface MeHubViewProps {
  user: UserProfile;
  social: SocialSummary;
  onUserUpdated: (user: UserProfile) => void;
  onOpenProfile: () => void;
  onOpenWallet: () => void;
  onOpenGames: () => void;
  onOpenRankings: () => void;
  onOpenFamily: () => void;
  onOpenBonds: (tab: 'cp' | 'brother' | 'sister') => void;
  onOpenControl: () => void;
  onOpenHostCenter: () => void;
  onOpenCreateRoom: () => void;
  onOpenMessages: () => void;
  onNotify: (msg: string) => void;
}

type InfoSheetType = 'family' | 'cp' | 'level' | 'host' | 'invite' | 'manager' | null;

export const MeHubView: React.FC<MeHubViewProps> = ({
  user,
  social,
  onUserUpdated,
  onOpenProfile,
  onOpenWallet,
  onOpenGames,
  onOpenRankings,
  onOpenFamily,
  onOpenBonds,
  onOpenControl,
  onOpenHostCenter,
  onOpenCreateRoom,
  onOpenMessages,
  onNotify,
}) => {
  const [infoSheet, setInfoSheet] = useState<InfoSheetType>(null);
  const [vipTierModal, setVipTierModal] = useState<'vip' | 'svip' | null>(null);
  const [progSettings, setProgSettings] = useState<ProgressionSettings>(DEFAULT_PROGRESSION_SETTINGS);
  const dec = { ...DEFAULT_USER_DECORATIONS, ...(user.decorations || {}) };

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

  const idProgress = computeLevelProgress('id', user.xp ?? 0, progSettings);
  const giftProgress = computeLevelProgress('gift', user.giftingXp ?? 0, progSettings);
  const gameProgress = computeLevelProgress('game', user.gameXp ?? 0, progSettings);
  const level = user.idLevel ?? idProgress.level;
  const giftingLevel = user.giftingLevel ?? giftProgress.level;
  const gameLevel = user.gameLevel ?? gameProgress.level;

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(user.username);
      onNotify(`Copied ID: ${user.username}`);
    } catch {
      onNotify(`ID: ${user.username}`);
    }
  };

  const copyInvite = async () => {
    const link = window.location.origin;
    try {
      await navigator.clipboard.writeText(link);
      onNotify('Invite link copied to clipboard!');
    } catch {
      onNotify(link);
    }
  };

  const menuRows: Array<{
    id: string;
    label: string;
    icon: React.FC<{ className?: string }>;
    accent: string;
    badge?: string;
    onClick: () => void;
  }> = [
    {
      id: 'games',
      label: 'Games & Arena',
      icon: Gamepad2,
      accent: 'from-[#F59E0B] to-[#D97706]',
      badge: 'HD',
      onClick: onOpenGames,
    },
    {
      id: 'frames_shop',
      label: 'VIP Frames',
      icon: Store,
      accent: 'from-[#A855F7] to-[#7C3AED]',
      badge: 'VIP',
      onClick: () => setVipTierModal('vip'),
    },
    {
      id: 'svip_frames',
      label: 'SVIP Frames',
      icon: Crown,
      accent: 'from-[#FDE047] to-[#B45309]',
      badge: 'SVIP',
      onClick: () => setVipTierModal('svip'),
    },
    {
      id: 'rankings',
      label: 'Rankings',
      icon: Trophy,
      accent: 'from-[#EAB308] to-[#CA8A04]',
      onClick: onOpenRankings,
    },
    {
      id: 'control',
      label: 'Control Panel',
      icon: Shield,
      accent: 'from-[#9333EA] to-[#6B21A8]',
      onClick: onOpenControl,
    },
    {
      id: 'family',
      label: 'Family',
      icon: Home,
      accent: 'from-[#EC4899] to-[#7C3AED]',
      onClick: onOpenFamily,
    },
    {
      id: 'cp',
      label: 'CP',
      icon: Heart,
      accent: 'from-[#F43F5E] to-[#A855F7]',
      badge: '1M',
      onClick: () => onOpenBonds('cp'),
    },
    {
      id: 'bonds',
      label: 'Brother and Sister',
      icon: Users,
      accent: 'from-[#8B5CF6] to-[#3B82F6]',
      badge: '1M',
      onClick: () => onOpenBonds('brother'),
    },
    {
      id: 'level',
      label: 'Level',
      icon: Award,
      accent: 'from-[#F59E0B] to-[#9333EA]',
      badge: `Lv.${level}`,
      onClick: () => setInfoSheet('level'),
    },
    {
      id: 'host',
      label: 'Host Center',
      icon: Headphones,
      accent: 'from-[#A855F7] to-[#EC4899]',
      badge: `${(user.diamonds ?? 0).toLocaleString()} 💎`,
      onClick: onOpenHostCenter,
    },
    {
      id: 'bd',
      label: 'BD Center',
      icon: Crown,
      accent: 'from-[#7C3AED] to-[#4F46E5]',
      onClick: onOpenControl,
    },
    {
      id: 'invite',
      label: 'Invite Friends',
      icon: UserPlus,
      accent: 'from-[#C026D3] to-[#7C3AED]',
      onClick: copyInvite,
    },
    {
      id: 'manager',
      label: 'Become a Manager',
      icon: Shield,
      accent: 'from-[#0EA5E9] to-[#7C3AED]',
      onClick: () => setInfoSheet('manager'),
    },
    {
      id: 'contact',
      label: 'Contact Us',
      icon: Headphones,
      accent: 'from-[#EC4899] to-[#9333EA]',
      onClick: onOpenMessages,
    },
    {
      id: 'setting',
      label: 'Setting',
      icon: Settings,
      accent: 'from-[#6366F1] to-[#7C3AED]',
      onClick: onOpenProfile,
    },
  ];

  return (
    <div className="min-h-[calc(100dvh-4rem)] pb-24 md:pb-12 bg-gradient-to-b from-[#4C1291] via-[#1C0A3B] to-[#0B0417]">
      <div className="max-w-4xl mx-auto px-4 pt-5 space-y-5">
        {/* Top Row: Me + Edit Profile */}
        <div className="flex items-center justify-between">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
            Me
          </h1>
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Edit profile"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#F3CF65]"
          >
            <Edit3 className="w-5 h-5" />
          </button>
        </div>

        {/* Profile Hero */}
        <div className="flex items-center gap-4">
          <button type="button" onClick={onOpenProfile} className="shrink-0">
            <AvatarWithFrame
              avatarUrl={user.avatarUrl}
              displayName={user.displayName}
              frameId={dec.frame}
              frameMeta={user.activeFrameMeta}
              micWaveId={dec.micWave}
              size="lg"
            />
          </button>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xl font-bold text-white truncate">{user.displayName}</span>
              {user.vipTier !== 'none' && (
                <span className="text-xs font-bold text-[#F3CF65]">
                  {user.vipTier.toUpperCase()}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={copyId}
              className="inline-flex items-center gap-1.5 text-xs text-[#D9C6F8] hover:text-white tabular-nums"
            >
              <span>ID: {user.username}</span>
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setInfoSheet('level')}
              className="flex flex-wrap items-center gap-1.5 pt-0.5"
              title="Tap to view all 3 independent Level Systems"
            >
              <LevelBadge type="id" level={level} size="sm" showLabel />
              <LevelBadge type="gift" level={giftingLevel} size="sm" showLabel />
              <LevelBadge type="game" level={gameLevel} size="sm" showLabel />
            </button>
          </div>
        </div>

        {/* Stats Strip */}
        <div className="grid grid-cols-3 gap-2 pt-1 text-center">
          <button type="button" onClick={onOpenMessages} className="py-2 rounded-xl hover:bg-white/5">
            <div className="text-xl font-bold text-white tabular-nums">{social.visitorsCount}</div>
            <div className="text-xs text-[#CBB6EB]">Visitors</div>
          </button>
          <button type="button" onClick={onOpenMessages} className="py-2 rounded-xl hover:bg-white/5">
            <div className="text-xl font-bold text-white tabular-nums">{social.followingCount}</div>
            <div className="text-xs text-[#CBB6EB]">Following</div>
          </button>
          <button type="button" onClick={onOpenMessages} className="py-2 rounded-xl hover:bg-white/5">
            <div className="text-xl font-bold text-white tabular-nums">{social.followersCount}</div>
            <div className="text-xs text-[#CBB6EB]">Followers</div>
          </button>
        </div>

        {/* Dual Coin Wallet Summary */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onOpenWallet}
            className="p-3.5 rounded-2xl bg-gradient-to-br from-[#23143B] to-[#130924] border border-[#D4AF37]/40 hover:border-[#F3CF65] text-left transition-colors"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#F3CF65]">
                My Own Coins
              </span>
              <Coins className="w-4 h-4 text-[#F3CF65] shrink-0" />
            </div>
            <div className="mt-1 text-lg sm:text-xl font-bold text-white tabular-nums truncate">
              {user.coins.toLocaleString()}
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenWallet}
            className="p-3.5 rounded-2xl bg-gradient-to-br from-[#0F2A25] to-[#0B171B] border border-emerald-400/35 hover:border-emerald-300 text-left transition-colors"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                Exchange Coins
              </span>
              <ArrowLeftRight className="w-4 h-4 text-emerald-300 shrink-0" />
            </div>
            <div className="mt-1 text-lg sm:text-xl font-bold text-white tabular-nums truncate">
              {(user.exchangeCoins ?? 0).toLocaleString()}
            </div>
          </button>
        </div>

        {/* VIP & SVIP Twin Banners (Separated VIP & SVIP Hubs with their own Frames) */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setVipTierModal('vip')}
            className="relative h-24 sm:h-28 rounded-2xl overflow-hidden border border-[#C084FC]/50 shadow-lg text-left group"
          >
            <img
              src={VIP_BANNER_IMG}
              alt="VIP Lounge Perks"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#1A0836]/25 via-[#1A0836]/40 to-[#0B0417]/85" />
            <div className="relative z-10 h-full px-3.5 flex flex-col items-end justify-center">
              <span className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wider drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
                VIP
              </span>
              <span className="text-[11px] font-semibold text-[#E9D5FF] drop-shadow">
                {user.vipTier === 'vip' || user.vipTier === 'svip' ? 'Active' : 'Explore'}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setVipTierModal('svip')}
            className="relative h-24 sm:h-28 rounded-2xl overflow-hidden border border-[#F3CF65]/60 shadow-lg text-left group"
          >
            <img
              src={SVIP_BANNER_IMG}
              alt="SVIP Imperial Perks"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#1A0836]/25 via-[#1A0836]/40 to-[#0B0417]/85" />
            <div className="relative z-10 h-full px-3.5 flex flex-col items-end justify-center">
              <span className="font-display text-2xl sm:text-3xl font-bold text-[#F3CF65] tracking-wider drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
                SVIP
              </span>
              <span className="text-[11px] font-semibold text-[#FEF08A] drop-shadow">
                {user.vipTier === 'svip' ? 'Active' : 'Explore'}
              </span>
            </div>
          </button>
        </div>

        {/* 4-Column Quick Actions: Wallet / Store / Bag / Reward */}
        <div className="grid grid-cols-4 gap-2 rounded-2xl bg-[#1A0B36]/85 border border-white/10 p-3">
          {[
            { label: 'Wallet', icon: Wallet, color: 'from-[#A855F7] to-[#EC4899]', onClick: onOpenWallet },
            { label: 'Store', icon: Store, color: 'from-[#6366F1] to-[#A855F7]', onClick: () => setVipTierModal('vip') },
            { label: 'Bag', icon: Backpack, color: 'from-[#D946EF] to-[#F43F5E]', onClick: () => setVipTierModal(user.vipTier === 'svip' ? 'svip' : 'vip') },
            { label: 'Reward', icon: Gift, color: 'from-[#F59E0B] to-[#EC4899]', onClick: onOpenWallet },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="min-h-[68px] rounded-xl hover:bg-white/5 flex flex-col items-center justify-center gap-1.5"
              >
                <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${item.color} flex items-center justify-center shadow-md`}>
                  <Icon className="w-5 h-5 text-white" />
                </div>
                <span className="text-xs font-semibold text-[#F3ECFF]">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Vertical Menu List */}
        <div className="rounded-2xl bg-[#180A33]/85 border border-white/10 divide-y divide-white/10 overflow-hidden">
          {menuRows.map((row) => {
            const Icon = row.icon;
            return (
              <button
                key={row.id}
                type="button"
                onClick={row.onClick}
                className="w-full min-h-[56px] px-4 flex items-center justify-between gap-3 hover:bg-white/5 text-left transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${row.accent} flex items-center justify-center shrink-0`}>
                    <Icon className="w-4.5 h-4.5 text-white" />
                  </div>
                  <span className="text-sm font-semibold text-white truncate">{row.label}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {row.badge && (
                    <span className="text-xs font-bold text-[#F3CF65] tabular-nums">{row.badge}</span>
                  )}
                  <ChevronRight className="w-4 h-4 text-[#BFA8E2]" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Info Modal Sheet */}
      {infoSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setInfoSheet(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#1A0A35] border border-[#D4AF37]/40 p-5 pb-safe space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#F3CF65]">
                {infoSheet === 'family'
                  ? 'Royal Family'
                  : infoSheet === 'cp'
                    ? 'CP Couple Gifts'
                    : infoSheet === 'level'
                      ? '3 Independent Level Systems (1–100)'
                      : infoSheet === 'host'
                        ? 'Host Center'
                        : 'Become a Manager'}
              </h2>
              <button
                type="button"
                onClick={() => setInfoSheet(null)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {infoSheet === 'level' ? (
              <div className="max-h-[60dvh] overflow-y-auto pr-0.5 space-y-3">
                <ThreeLevelsShowcase
                  idXp={user.xp ?? 0}
                  giftingXp={user.giftingXp ?? 0}
                  gameXp={user.gameXp ?? 0}
                  settings={progSettings}
                />
              </div>
            ) : (
              <p className="text-sm text-[#E9D5FF] leading-relaxed">
                {infoSheet === 'family'
                  ? 'Join friends inside your voice rooms, follow each other, and compete together on the ROYAL JUTT rankings.'
                  : infoSheet === 'cp'
                    ? 'Open any Voice Room and tap the Gift tray → CP to launch full-screen animated couple video shows.'
                    : infoSheet === 'host'
                      ? 'Create your own 30-seat voice lounge, customize your room ID number, upload gallery wallpapers, and play live room music.'
                      : 'Contact the ROYAL JUTT Owner via Official Support in Messages to request Manager, Admin, or BD access.'}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setInfoSheet(null)}
                className="min-h-[44px] rounded-xl bg-white/10 text-white text-xs font-bold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const s = infoSheet;
                  setInfoSheet(null);
                  if (s === 'host') onOpenCreateRoom();
                  else if (s === 'manager') onOpenMessages();
                  else onOpenProfile();
                }}
                className="min-h-[44px] rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold"
              >
                {infoSheet === 'host' ? 'Create Room' : infoSheet === 'manager' ? 'Message Owner' : 'My Profile'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Separated VIP Active & SVIP Active Hubs with Dedicated Frames + Owner Add Frame Control */}
      {vipTierModal && (
        <VipTierHubModal
          tier={vipTierModal}
          user={user}
          onUserUpdated={onUserUpdated}
          onClose={() => setVipTierModal(null)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
