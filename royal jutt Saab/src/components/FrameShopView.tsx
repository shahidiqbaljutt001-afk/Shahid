import React, { useMemo, useState } from 'react';
import { Check, Coins, Crown, Lock, Sparkles, X } from 'lucide-react';
import {
  equipDecorationApi,
  purchaseCustomFrameApi,
  unlockDecorationApi,
} from '../services/api';
import {
  DECORATION_CATALOG,
  DEFAULT_USER_DECORATIONS,
  isDecorationUnlockedForUser,
  type DecorationItem,
} from '../shared/decorations';
import type {
  ActiveFrameVisual,
  CustomFrameDefinition,
  FrameOwnershipInfo,
  UserProfile,
} from '../shared/types';
import { AvatarWithFrame } from './AvatarWithFrame';

type ShopFilter = 'all' | 'vip' | 'svip' | 'stylish' | 'animated' | 'free' | 'owned';

const FILTER_TABS: Array<{ id: ShopFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'vip', label: 'VIP' },
  { id: 'svip', label: 'SVIP' },
  { id: 'stylish', label: 'Stylish' },
  { id: 'animated', label: 'Animated' },
  { id: 'free', label: 'Free' },
  { id: 'owned', label: 'My Frames' },
];

interface FrameShopViewProps {
  user: UserProfile;
  customFrames: CustomFrameDefinition[];
  unlockedFrameIds: string[];
  ownershipMap: Record<string, FrameOwnershipInfo>;
  onUserUpdated: (user: UserProfile) => void;
  onReloadCatalog: () => void;
  onNotify: (msg: string) => void;
}

function formatExpiryShort(expiresAt: string | null | undefined, defaultDays: number): string {
  if (expiresAt === null) return 'Lifetime';
  if (expiresAt) {
    const diffMs = Date.parse(expiresAt) - Date.now();
    if (diffMs <= 0) return 'Expired';
    const daysLeft = Math.ceil(diffMs / 86400_000);
    if (daysLeft === 1) return '1 day left';
    return `${daysLeft} days left`;
  }
  return defaultDays === 0 ? 'Lifetime' : `${defaultDays} days`;
}

function toVisualMeta(cf: CustomFrameDefinition): ActiveFrameVisual {
  return {
    id: cf.id,
    name: cf.name,
    badgeLabel: cf.badgeLabel,
    frameStyle: cf.frameStyle,
    primaryColor: cf.primaryColor,
    secondaryColor: cf.secondaryColor,
    animationStyle: cf.animationStyle,
    frameImageUrl: cf.frameImageUrl || null,
    membershipLevel: cf.membershipLevel,
    customText: cf.customText || null,
    textColor: cf.textColor,
    textBgColor: cf.textBgColor,
    textFont: cf.textFont,
    textSize: cf.textSize,
    textPosition: cf.textPosition,
  };
}

export const FrameShopView: React.FC<FrameShopViewProps> = ({
  user,
  customFrames,
  unlockedFrameIds,
  ownershipMap,
  onUserUpdated,
  onReloadCatalog,
  onNotify,
}) => {
  const [filter, setFilter] = useState<ShopFilter>('all');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  const dec = { ...DEFAULT_USER_DECORATIONS, ...(user.decorations || {}) };
  const equippedFrame = dec.frame || 'none';
  const unlockedKeys = user.unlockedDecorations || [];

  const builtinFrames = useMemo(
    () => DECORATION_CATALOG.filter((d) => d.category === 'frame' && d.id !== 'none'),
    []
  );

  const officialFrames = useMemo(
    () => customFrames.filter((f) => f.category === 'frame' && f.enabled !== false),
    [customFrames]
  );

  const filteredOfficial = useMemo(() => {
    return officialFrames.filter((cf) => {
      const owned = user.role === 'super_admin' || unlockedFrameIds.includes(cf.id);
      if (filter === 'vip') return cf.membershipLevel === 'vip';
      if (filter === 'svip') return cf.membershipLevel === 'svip' || cf.membershipLevel === 'royal' || cf.membershipLevel === 'imperial';
      if (filter === 'stylish') {
        return ['fashion', 'modern', 'luxury', 'diamond', 'neon', 'floral'].includes(cf.frameStyle || '');
      }
      if (filter === 'animated') return Boolean(cf.animationStyle && cf.animationStyle !== 'none') || (cf.frameImageUrl || '').toLowerCase().endsWith('.gif');
      if (filter === 'free') return cf.priceCoins === 0;
      if (filter === 'owned') return owned || cf.personalizedForUserId === user.id;
      return true;
    });
  }, [officialFrames, filter, unlockedFrameIds, user.role, user.id]);

  const filteredBuiltin = useMemo(() => {
    return builtinFrames.filter((item) => {
      const unlocked = isDecorationUnlockedForUser(item, unlockedKeys, user.vipTier, user.role);
      if (filter === 'vip') return item.vipIncluded === 'vip' || item.badge.toLowerCase().includes('vip');
      if (filter === 'svip') return item.vipIncluded === 'svip';
      if (filter === 'stylish') return ['violet_neon', 'rose_velvet', 'emerald_sultan'].includes(item.id);
      if (filter === 'animated') return item.id === 'svip_celestial';
      if (filter === 'free') return item.cost === 0;
      if (filter === 'owned') return unlocked;
      return true;
    });
  }, [builtinFrames, filter, unlockedKeys, user.vipTier, user.role]);

  const handleRemoveFrame = async () => {
    setRemoving(true);
    try {
      const res = await equipDecorationApi('frame', 'none');
      onUserUpdated(res.user);
      onNotify('Frame removed. Classic rim is now active.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to remove frame.');
    } finally {
      setRemoving(false);
    }
  };

  const handleOfficialAction = async (cf: CustomFrameDefinition) => {
    const customId = `custom:${cf.id}`;
    const owned = user.role === 'super_admin' || unlockedFrameIds.includes(cf.id);
    const canClaimFree = cf.priceCoins === 0 && cf.shopVisible !== false && (!cf.personalizedForUserId || cf.personalizedForUserId === user.id);
    const canPurchase = cf.shopVisible !== false && (!cf.personalizedForUserId || cf.personalizedForUserId === user.id);

    setBusyKey(customId);
    try {
      if (owned) {
        const res = await equipDecorationApi('frame', customId);
        onUserUpdated(res.user);
        onNotify(`Equipped "${cf.name}"!`);
      } else if (canPurchase || canClaimFree) {
        const res = await purchaseCustomFrameApi(cf.id, true);
        onUserUpdated(res.user);
        onReloadCatalog();
        onNotify(
          res.spentCoins > 0
            ? `Purchased & equipped "${cf.name}" (-${res.spentCoins.toLocaleString()} coins)!`
            : `Claimed & equipped "${cf.name}"!`
        );
      } else {
        onNotify('This exclusive frame is granted by Admin or Super Admin.');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to apply frame.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleBuiltinAction = async (item: DecorationItem) => {
    const unlocked = isDecorationUnlockedForUser(item, unlockedKeys, user.vipTier, user.role);
    setBusyKey(item.id);
    try {
      if (unlocked) {
        const res = await equipDecorationApi('frame', item.id);
        onUserUpdated(res.user);
        onNotify(`Equipped "${item.name}"!`);
      } else {
        const res = await unlockDecorationApi('frame', item.id, true);
        onUserUpdated(res.user);
        onNotify(
          res.spentCoins > 0
            ? `Unlocked & equipped "${item.name}" (-${res.spentCoins.toLocaleString()} coins)!`
            : `Equipped "${item.name}"!`
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to apply frame.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Live Equipped Preview Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div className="flex items-center gap-4 min-w-0">
          <AvatarWithFrame
            avatarUrl={user.avatarUrl}
            displayName={user.displayName}
            frameId={equippedFrame}
            frameMeta={user.activeFrameMeta}
            size="lg"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate">
              {user.activeFrameMeta?.name || (equippedFrame === 'none' ? 'No Frame Equipped' : equippedFrame.replace(/_/g, ' '))}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#B6ACC8] mt-1">
              <span>{user.vipTier !== 'none' ? `${user.vipTier.toUpperCase()} Member` : 'Standard Member'}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#F3CF65] font-mono tabular-nums inline-flex items-center gap-1">
                <Coins className="w-3.5 h-3.5" /> {user.coins.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {equippedFrame !== 'none' && (
          <button
            type="button"
            disabled={removing}
            onClick={handleRemoveFrame}
            className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-rose-950/60 border border-white/15 hover:border-rose-500/40 text-xs font-semibold text-[#E6DFF5] inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
            {removing ? 'Removing...' : 'Remove Frame'}
          </button>
        )}
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-[#09080D] rounded-xl border border-white/10 overflow-x-auto">
        {FILTER_TABS.map((t) => {
          const active = filter === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Official & Custom Frames Grid */}
      {filteredOfficial.length === 0 && filteredBuiltin.length === 0 ? (
        <div className="py-10 text-center text-sm text-[#A89EC0]">
          No frames match this filter yet. Check back or explore All frames.
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredOfficial.map((cf) => {
            const customId = `custom:${cf.id}`;
            const isOwned = user.role === 'super_admin' || unlockedFrameIds.includes(cf.id);
            const ownership = ownershipMap[cf.id];
            const isEquipped = equippedFrame === customId;
            const isBusy = busyKey === customId;
            const isPersonalizedForMe = cf.personalizedForUserId === user.id;
            const isExclusiveGrantOnly = cf.shopVisible === false && !isOwned;
            const expiryText = formatExpiryShort(
              isOwned ? ownership?.expiresAt : undefined,
              cf.defaultDurationDays
            );

            return (
              <div
                key={customId}
                className={`p-3.5 sm:p-4 rounded-2xl border flex flex-col justify-between gap-3 transition-colors ${
                  isEquipped
                    ? 'bg-[#241247] border-[#D4AF37] shadow-[0_0_20px_rgba(212,175,55,0.22)]'
                    : 'bg-[#170D2C] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-white truncate">{cf.name}</div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#B6ACC8] mt-0.5">
                      <span className="text-[#F3CF65] font-semibold">
                        {cf.membershipLevel.toUpperCase()}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{cf.frameStyle ? cf.frameStyle.replace('_', ' ') : 'Official'}</span>
                      {isPersonalizedForMe && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-300">Just for you</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Live Frame Preview */}
                  <div className="h-28 sm:h-32 rounded-xl bg-[#0D061B] flex items-center justify-center overflow-hidden px-2">
                    <AvatarWithFrame
                      avatarUrl={user.avatarUrl}
                      displayName={user.displayName}
                      frameId={customId}
                      frameMeta={toVisualMeta(cf)}
                      size="lg"
                    />
                  </div>

                  {cf.description && (
                    <p className="text-[11px] text-[#B6ACC8] leading-snug line-clamp-2">{cf.description}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] text-center font-mono tabular-nums text-[#D6CEE8]">
                    {isOwned ? (
                      <span className="text-emerald-400 font-semibold">Owned · {expiryText}</span>
                    ) : cf.priceCoins === 0 && !isExclusiveGrantOnly ? (
                      <span className="text-emerald-300 font-semibold">Free · {expiryText}</span>
                    ) : isExclusiveGrantOnly ? (
                      <span className="text-[#C4B5FD]">Admin Grant Only · {expiryText}</span>
                    ) : (
                      <span className="text-[#F3CF65] font-bold inline-flex items-center gap-1">
                        <Coins className="w-3 h-3" /> {cf.priceCoins.toLocaleString()} · {expiryText}
                      </span>
                    )}
                  </div>

                  {isEquipped ? (
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled
                        className="min-h-[40px] rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Active
                      </button>
                      <button
                        type="button"
                        disabled={removing}
                        onClick={handleRemoveFrame}
                        className="min-h-[40px] rounded-xl bg-white/10 hover:bg-rose-950/60 text-xs font-semibold text-white"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy || isExclusiveGrantOnly}
                      onClick={() => handleOfficialAction(cf)}
                      className={`w-full min-h-[42px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-55 ${
                        isOwned
                          ? 'bg-[#7C3AED] hover:bg-[#9333EA] text-white'
                          : isExclusiveGrantOnly
                            ? 'bg-white/10 text-[#A89EC0]'
                            : cf.priceCoins === 0
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                              : 'bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D]'
                      }`}
                    >
                      {isBusy ? (
                        'Please wait...'
                      ) : isOwned ? (
                        'Equip Frame'
                      ) : isExclusiveGrantOnly ? (
                        <>
                          <Lock className="w-3.5 h-3.5" /> Exclusive
                        </>
                      ) : cf.priceCoins === 0 ? (
                        <>
                          <Sparkles className="w-3.5 h-3.5" /> Claim Free
                        </>
                      ) : (
                        <>
                          <Crown className="w-3.5 h-3.5" /> Buy &amp; Equip
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {filteredBuiltin.map((item) => {
            const unlocked = isDecorationUnlockedForUser(item, unlockedKeys, user.vipTier, user.role);
            const isEquipped = equippedFrame === item.id;
            const isBusy = busyKey === item.id;

            return (
              <div
                key={`builtin:${item.id}`}
                className={`p-3.5 sm:p-4 rounded-2xl border flex flex-col justify-between gap-3 transition-colors ${
                  isEquipped
                    ? 'bg-[#241247] border-[#D4AF37] shadow-[0_0_20px_rgba(212,175,55,0.22)]'
                    : 'bg-[#170D2C] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-white truncate">{item.name}</div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#B6ACC8] mt-0.5">
                      <span className="text-[#F3CF65] font-semibold">{item.badge}</span>
                      <span aria-hidden="true">·</span>
                      <span>Classic</span>
                    </div>
                  </div>

                  <div className="h-28 sm:h-32 rounded-xl bg-[#0D061B] flex items-center justify-center overflow-hidden px-2">
                    <AvatarWithFrame
                      avatarUrl={user.avatarUrl}
                      displayName={user.displayName}
                      frameId={item.id}
                      size="lg"
                    />
                  </div>

                  <p className="text-[11px] text-[#B6ACC8] leading-snug line-clamp-2">{item.description}</p>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] text-center font-mono tabular-nums">
                    {unlocked ? (
                      <span className="text-emerald-400 font-semibold">
                        {item.vipIncluded && (user.vipTier === 'svip' || (user.vipTier === 'vip' && item.vipIncluded === 'vip'))
                          ? `${user.vipTier.toUpperCase()} Included`
                          : 'Owned · Lifetime'}
                      </span>
                    ) : (
                      <span className="text-[#F3CF65] font-bold inline-flex items-center gap-1">
                        <Coins className="w-3 h-3" /> {item.cost.toLocaleString()} · Lifetime
                      </span>
                    )}
                  </div>

                  {isEquipped ? (
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled
                        className="min-h-[40px] rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Active
                      </button>
                      <button
                        type="button"
                        disabled={removing}
                        onClick={handleRemoveFrame}
                        className="min-h-[40px] rounded-xl bg-white/10 hover:bg-rose-950/60 text-xs font-semibold text-white"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleBuiltinAction(item)}
                      className={`w-full min-h-[42px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-55 ${
                        unlocked
                          ? 'bg-[#7C3AED] hover:bg-[#9333EA] text-white'
                          : 'bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D]'
                      }`}
                    >
                      {isBusy ? 'Applying...' : unlocked ? 'Equip Frame' : 'Buy & Equip'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
