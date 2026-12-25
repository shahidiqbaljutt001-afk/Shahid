import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Crown,
  ImagePlus,
  Lock,
  MessageSquare,
  Plus,
  Sparkles,
  Trash2,
  Waves,
  X,
} from 'lucide-react';
import {
  createCustomFrameApi,
  deleteCustomFrameApi,
  equipDecorationApi,
  fetchFramesCatalogApi,
  purchaseCustomFrameApi,
  unlockDecorationApi,
  uploadCustomFrameMediaApi,
} from '../services/api';
import {
  DECORATION_CATALOG,
  DEFAULT_USER_DECORATIONS,
  getChatBubbleClass,
  getEntryEffectConfig,
  getMicWaveRingClass,
  getPersonalBgClass,
  isDecorationUnlockedForUser,
  type DecorationItem,
} from '../shared/decorations';
import type {
  ActiveFrameVisual,
  CustomFrameDefinition,
  FrameOwnershipInfo,
  FrameStylePreset,
  UserProfile,
} from '../shared/types';
import { AvatarWithFrame } from './AvatarWithFrame';
import { RoomThemeBackdrop } from './RoomThemeBackdrop';

interface VipTierHubModalProps {
  tier: 'vip' | 'svip';
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onClose: () => void;
  onSwitchTier?: (nextTier: 'vip' | 'svip') => void;
  onNotify: (msg: string) => void;
}

const STYLE_PRESETS: Array<{ id: FrameStylePreset; label: string; primary: string; secondary: string }> = [
  { id: 'golden', label: 'Golden', primary: '#FDE047', secondary: '#B45309' },
  { id: 'diamond', label: 'Diamond', primary: '#E0F2FE', secondary: '#A855F7' },
  { id: 'neon', label: 'Neon', primary: '#22D3EE', secondary: '#EC4899' },
  { id: 'luxury', label: 'Luxury', primary: '#34D399', secondary: '#FDE047' },
  { id: 'modern', label: 'Modern', primary: '#C4B5FD', secondary: '#7C3AED' },
  { id: 'fashion', label: 'Fashion', primary: '#FB7185', secondary: '#FBBF24' },
  { id: 'floral', label: 'Floral', primary: '#F9A8D4', secondary: '#F43F5E' },
  { id: 'celestial', label: 'Celestial', primary: '#FEF08A', secondary: '#38BDF8' },
  { id: 'fire', label: 'Fiery', primary: '#FB923C', secondary: '#DC2626' },
];

const ANIM_OPTIONS: Array<{ id: 'none' | 'shimmer' | 'pulse' | 'aurora' | 'crown_rain'; label: string }> = [
  { id: 'shimmer', label: 'Shimmer' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'crown_rain', label: 'Crown Rain' },
  { id: 'none', label: 'Static' },
];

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

function isSvipFrameLevel(level: string): boolean {
  return level === 'svip' || level === 'royal' || level === 'imperial';
}

export const VipTierHubModal: React.FC<VipTierHubModalProps> = ({
  tier,
  user,
  onUserUpdated,
  onClose,
  onNotify,
}) => {
  const isSvip = tier === 'svip';
  const canManageFrames =
    user.role === 'super_admin' || user.role === 'manager' || user.role === 'admin';
  const hasTierAccess = isSvip
    ? user.vipTier === 'svip' || user.role === 'super_admin'
    : user.vipTier === 'vip' || user.vipTier === 'svip' || user.role === 'super_admin';

  const [subTab, setSubTab] = useState<'frames' | 'perks' | 'add_frame'>('frames');
  const [customFrames, setCustomFrames] = useState<CustomFrameDefinition[]>([]);
  const [unlockedFrameIds, setUnlockedFrameIds] = useState<string[]>([]);
  const [ownershipMap, setOwnershipMap] = useState<Record<string, FrameOwnershipInfo>>({});
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  // Add New Frame form state (owner / admin)
  const [frameName, setFrameName] = useState('');
  const [frameDesc, setFrameDesc] = useState('');
  const [frameStyle, setFrameStyle] = useState<FrameStylePreset>(isSvip ? 'celestial' : 'diamond');
  const [frameAnim, setFrameAnim] = useState<'none' | 'shimmer' | 'pulse' | 'aurora' | 'crown_rain'>('shimmer');
  const [badgeLabel, setBadgeLabel] = useState(isSvip ? 'SVIP' : 'VIP');
  const [priceCoins, setPriceCoins] = useState(0);
  const [durationDays, setDurationDays] = useState(0);
  const [frameImageUrl, setFrameImageUrl] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [creatingFrame, setCreatingFrame] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const dec = { ...DEFAULT_USER_DECORATIONS, ...(user.decorations || {}) };
  const equippedFrame = dec.frame || 'none';
  const unlockedKeys = user.unlockedDecorations || [];

  const loadFrames = async () => {
    setLoading(true);
    try {
      const data = await fetchFramesCatalogApi();
      setCustomFrames(data.frames.filter((f) => f.category === 'frame' && f.enabled !== false));
      setUnlockedFrameIds(data.unlockedFrameIds);
      setOwnershipMap(data.ownershipMap || {});
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load frames.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSubTab('frames');
    setBadgeLabel(tier === 'svip' ? 'SVIP' : 'VIP');
    setFrameStyle(tier === 'svip' ? 'celestial' : 'diamond');
    void loadFrames();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tier]);

  // Strictly separate VIP vs SVIP built-in frames
  const tierBuiltinFrames = useMemo(
    () =>
      DECORATION_CATALOG.filter((d) => {
        if (d.category !== 'frame' || d.id === 'none') return false;
        if (isSvip) return d.vipIncluded === 'svip';
        return d.vipIncluded === 'vip' || (!d.vipIncluded && d.cost > 0);
      }),
    [isSvip]
  );

  // Strictly separate VIP vs SVIP custom admin frames
  const tierCustomFrames = useMemo(
    () =>
      customFrames.filter((cf) =>
        isSvip ? isSvipFrameLevel(cf.membershipLevel) : !isSvipFrameLevel(cf.membershipLevel)
      ),
    [customFrames, isSvip]
  );

  // Strictly separate VIP vs SVIP non-frame perks (entry, bubble, mic wave, personal bg, room bg)
  const tierPerks = useMemo(
    () =>
      DECORATION_CATALOG.filter((d) => {
        if (d.category === 'frame') return false;
        return d.vipIncluded === tier;
      }),
    [tier]
  );

  const selectedStyleObj = useMemo(
    () => STYLE_PRESETS.find((s) => s.id === frameStyle) || STYLE_PRESETS[0],
    [frameStyle]
  );

  const handleRemoveFrame = async () => {
    setRemoving(true);
    try {
      const res = await equipDecorationApi('frame', 'none');
      onUserUpdated(res.user);
      onNotify('Frame removed.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to remove frame.');
    } finally {
      setRemoving(false);
    }
  };

  const handleBuiltinAction = async (item: DecorationItem) => {
    const unlocked = isDecorationUnlockedForUser(item, unlockedKeys, user.vipTier, user.role);
    const key = `${item.category}:${item.id}`;
    setBusyKey(key);
    try {
      if (unlocked) {
        const res = await equipDecorationApi(item.category, item.id);
        onUserUpdated(res.user);
        onNotify(`Equipped "${item.name}"!`);
      } else {
        const res = await unlockDecorationApi(item.category, item.id, true);
        onUserUpdated(res.user);
        onNotify(
          res.spentCoins > 0
            ? `Unlocked & equipped "${item.name}" (-${res.spentCoins.toLocaleString()} coins)!`
            : `Equipped "${item.name}"!`
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to apply item.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCustomFrameAction = async (cf: CustomFrameDefinition) => {
    const customId = `custom:${cf.id}`;
    const owned = user.role === 'super_admin' || unlockedFrameIds.includes(cf.id);
    setBusyKey(customId);
    try {
      if (owned) {
        const res = await equipDecorationApi('frame', customId);
        onUserUpdated(res.user);
        onNotify(`Equipped "${cf.name}"!`);
      } else {
        const res = await purchaseCustomFrameApi(cf.id, true);
        onUserUpdated(res.user);
        await loadFrames();
        onNotify(
          res.spentCoins > 0
            ? `Unlocked & equipped "${cf.name}" (-${res.spentCoins.toLocaleString()} coins)!`
            : `Claimed & equipped "${cf.name}"!`
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to equip frame.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteFrame = async (cf: CustomFrameDefinition) => {
    setBusyKey(`del:${cf.id}`);
    try {
      await deleteCustomFrameApi(cf.id);
      if (equippedFrame === `custom:${cf.id}`) {
        const res = await equipDecorationApi('frame', 'none');
        onUserUpdated(res.user);
      }
      await loadFrames();
      onNotify(`Deleted frame "${cf.name}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete frame.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateFrame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!frameName.trim()) {
      onNotify('Enter a frame name.');
      return;
    }
    setCreatingFrame(true);
    try {
      const created = (
        await createCustomFrameApi({
          name: frameName,
          description: frameDesc || `${tier.toUpperCase()} exclusive avatar frame`,
          category: 'frame',
          membershipLevel: tier,
          frameStyle,
          badgeLabel: badgeLabel || tier.toUpperCase(),
          primaryColor: selectedStyleObj.primary,
          secondaryColor: selectedStyleObj.secondary,
          animationStyle: frameAnim,
          frameImageUrl: frameImageUrl || null,
          enabled: true,
          isPublished: true,
          shopVisible: true,
          priceCoins,
          defaultDurationDays: durationDays,
          approvedForStaff: true,
        })
      ).frame;
      setFrameName('');
      setFrameDesc('');
      setFrameImageUrl('');
      setPriceCoins(0);
      setDurationDays(0);
      await loadFrames();
      setSubTab('frames');
      onNotify(`Added new ${tier.toUpperCase()} frame: "${created.name}"!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create frame.');
    } finally {
      setCreatingFrame(false);
    }
  };

  const getEquippedIdForCat = (cat: DecorationItem['category']): string => {
    switch (cat) {
      case 'frame': return dec.frame;
      case 'entry': return dec.entryEffect;
      case 'bubble': return dec.chatBubble;
      case 'mic_wave': return dec.micWave;
      case 'personal_bg': return dec.personalBg;
      case 'room_bg': return dec.roomTheme;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full sm:max-w-2xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border overflow-hidden shadow-2xl ${
          isSvip
            ? 'bg-gradient-to-b from-[#2A1B08] via-[#150E1E] to-[#09080D] border-[#F3CF65]/55'
            : 'bg-gradient-to-b from-[#2E1065] via-[#180A33] to-[#09080D] border-[#C084FC]/55'
        }`}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isSvip
                  ? 'bg-gradient-to-br from-[#FDE047] to-[#B45309] text-[#1C0F00]'
                  : 'bg-gradient-to-br from-[#C084FC] to-[#7C3AED] text-white'
              }`}
            >
              <Crown className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  className={`font-display text-lg font-bold truncate ${
                    isSvip ? 'text-[#F3CF65]' : 'text-[#E9D5FF]'
                  }`}
                >
                  {isSvip ? 'SVIP Imperial Lounge' : 'VIP Privilege Lounge'}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    hasTierAccess
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                      : 'bg-white/10 text-white/75 border border-white/15'
                  }`}
                >
                  {hasTierAccess ? 'Active' : 'Explore'}
                </span>
              </div>
              <p className="text-[11px] text-[#CBB6EB] truncate">
                {isSvip
                  ? 'Exclusive SVIP frames, diamond entries, aurora bubbles & sovereign room themes.'
                  : 'Exclusive VIP frames, golden carpet entries, flame mic waves & velvet themes.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-Tabs: Frames · Perks · (+ Add Frame for Owner/Admin) */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-5 py-2.5 border-b border-white/10 bg-black/25">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSubTab('frames')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                subTab === 'frames'
                  ? isSvip
                    ? 'bg-[#F3CF65] text-[#1C0F00]'
                    : 'bg-[#A855F7] text-white'
                  : 'bg-white/5 text-[#CBB6EB] hover:text-white'
              }`}
            >
              {isSvip ? 'SVIP Frames' : 'VIP Frames'} ({tierBuiltinFrames.length + tierCustomFrames.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('perks')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                subTab === 'perks'
                  ? isSvip
                    ? 'bg-[#F3CF65] text-[#1C0F00]'
                    : 'bg-[#A855F7] text-white'
                  : 'bg-white/5 text-[#CBB6EB] hover:text-white'
              }`}
            >
              {isSvip ? 'SVIP Perks' : 'VIP Perks'} ({tierPerks.length})
            </button>
          </div>

          {canManageFrames && (
            <button
              type="button"
              onClick={() => setSubTab(subTab === 'add_frame' ? 'frames' : 'add_frame')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap transition ${
                subTab === 'add_frame'
                  ? 'bg-emerald-500 text-white'
                  : 'bg-emerald-600/85 hover:bg-emerald-500 text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" /> Add Frame
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {subTab === 'frames' && (
            <>
              {/* Current Equipped Frame strip */}
              <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-black/35 border border-white/10">
                <div className="flex items-center gap-3 min-w-0">
                  <AvatarWithFrame
                    avatarUrl={user.avatarUrl}
                    displayName={user.displayName}
                    frameId={equippedFrame}
                    frameMeta={user.activeFrameMeta}
                    micWaveId={dec.micWave}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-[#BFA8E2] font-semibold">
                      Equipped Frame
                    </div>
                    <div className="text-xs font-bold text-white truncate">
                      {user.activeFrameMeta?.name ||
                        (equippedFrame === 'none' ? 'No Frame Equipped' : equippedFrame.replace(/_/g, ' '))}
                    </div>
                  </div>
                </div>
                {equippedFrame !== 'none' && (
                  <button
                    type="button"
                    disabled={removing}
                    onClick={handleRemoveFrame}
                    className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-rose-600/40 text-xs font-semibold text-white shrink-0"
                  >
                    {removing ? 'Removing...' : 'Remove'}
                  </button>
                )}
              </div>

              {loading ? (
                <div className="text-center py-8 text-xs text-[#CBB6EB]">
                  Loading {tier.toUpperCase()} frames...
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {/* Custom Admin-Added Frames for this Tier */}
                  {tierCustomFrames.map((cf) => {
                    const customId = `custom:${cf.id}`;
                    const owned = user.role === 'super_admin' || unlockedFrameIds.includes(cf.id);
                    const isEquipped = equippedFrame === customId;
                    const ownInfo = ownershipMap[cf.id];
                    const busy = busyKey === customId;
                    return (
                      <div
                        key={cf.id}
                        className={`relative p-3 rounded-2xl border flex flex-col justify-between gap-2.5 ${
                          isEquipped
                            ? 'bg-[#2A1554] border-[#F3CF65] shadow-[0_0_16px_rgba(243,207,101,0.28)]'
                            : 'bg-[#120926]/90 border-white/15'
                        }`}
                      >
                        {canManageFrames && (
                          <button
                            type="button"
                            disabled={busyKey === `del:${cf.id}`}
                            onClick={() => handleDeleteFrame(cf)}
                            title="Delete frame"
                            aria-label={`Delete ${cf.name}`}
                            className="absolute top-2 right-2 z-10 w-6 h-6 rounded-full bg-black/60 hover:bg-rose-600 text-rose-200 hover:text-white flex items-center justify-center"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                        <div className="space-y-1.5 text-center">
                          <div className="flex justify-center pt-1">
                            <AvatarWithFrame
                              avatarUrl={user.avatarUrl}
                              displayName={user.displayName}
                              frameId={customId}
                              frameMeta={toVisualMeta(cf)}
                              size="lg"
                            />
                          </div>
                          <div className="text-xs font-bold text-white truncate">{cf.name}</div>
                          <div className="text-[10px] font-bold text-[#F3CF65]">
                            {cf.badgeLabel} ·{' '}
                            {cf.priceCoins === 0 ? 'Free' : `${cf.priceCoins.toLocaleString()} coins`}
                          </div>
                          {ownInfo?.expiresAt && (
                            <div className="text-[9px] text-emerald-300">
                              Expires {new Date(ownInfo.expiresAt).toLocaleDateString()}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={busy || isEquipped}
                          onClick={() => handleCustomFrameAction(cf)}
                          className={`w-full min-h-[34px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 disabled:opacity-75 ${
                            isEquipped
                              ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                              : owned
                                ? isSvip
                                  ? 'bg-[#F3CF65] text-[#1C0F00]'
                                  : 'bg-[#A855F7] text-white'
                                : 'bg-[#D4AF37] text-[#09080D]'
                          }`}
                        >
                          {isEquipped ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> In Use
                            </>
                          ) : owned ? (
                            busy ? 'Applying...' : 'Equip'
                          ) : cf.priceCoins === 0 ? (
                            busy ? 'Claiming...' : 'Claim Free'
                          ) : (
                            <>
                              <Lock className="w-3 h-3" /> {busy ? 'Buying...' : 'Buy'}
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}

                  {/* Built-in Frames for this Tier */}
                  {tierBuiltinFrames.map((item) => {
                    const unlocked = isDecorationUnlockedForUser(
                      item,
                      unlockedKeys,
                      user.vipTier,
                      user.role
                    );
                    const isEquipped = equippedFrame === item.id;
                    const key = `${item.category}:${item.id}`;
                    const busy = busyKey === key;
                    return (
                      <div
                        key={key}
                        className={`p-3 rounded-2xl border flex flex-col justify-between gap-2.5 ${
                          isEquipped
                            ? 'bg-[#2A1554] border-[#F3CF65] shadow-[0_0_16px_rgba(243,207,101,0.28)]'
                            : 'bg-[#120926]/90 border-white/15'
                        }`}
                      >
                        <div className="space-y-1.5 text-center">
                          <div className="flex justify-center pt-1">
                            <AvatarWithFrame
                              avatarUrl={user.avatarUrl}
                              displayName={user.displayName}
                              frameId={item.id}
                              size="lg"
                            />
                          </div>
                          <div className="text-xs font-bold text-white truncate">{item.name}</div>
                          <div className="text-[10px] font-bold text-[#F3CF65]">
                            {item.badge} ·{' '}
                            {unlocked
                              ? item.vipIncluded
                                ? `${tier.toUpperCase()} Included`
                                : 'Owned'
                              : `${item.cost.toLocaleString()} coins`}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy || isEquipped}
                          onClick={() => handleBuiltinAction(item)}
                          className={`w-full min-h-[34px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 disabled:opacity-75 ${
                            isEquipped
                              ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                              : unlocked
                                ? isSvip
                                  ? 'bg-[#F3CF65] text-[#1C0F00]'
                                  : 'bg-[#A855F7] text-white'
                                : 'bg-[#D4AF37] text-[#09080D]'
                          }`}
                        >
                          {isEquipped ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> In Use
                            </>
                          ) : unlocked ? (
                            busy ? 'Applying...' : 'Equip'
                          ) : (
                            <>
                              <Lock className="w-3 h-3" /> {busy ? 'Unlocking...' : 'Unlock'}
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {subTab === 'perks' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {tierPerks.map((item) => {
                const unlocked = isDecorationUnlockedForUser(
                  item,
                  unlockedKeys,
                  user.vipTier,
                  user.role
                );
                const isEquipped = getEquippedIdForCat(item.category) === item.id;
                const key = `${item.category}:${item.id}`;
                const busy = busyKey === key;

                return (
                  <div
                    key={key}
                    className={`p-3.5 rounded-2xl border flex flex-col justify-between gap-2.5 ${
                      isEquipped
                        ? 'bg-[#2A1554] border-[#F3CF65]'
                        : 'bg-[#120926]/90 border-white/15'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white truncate">{item.name}</span>
                        <span className="text-[10px] font-bold text-[#F3CF65] shrink-0">{item.badge}</span>
                      </div>

                      <div className="h-20 rounded-xl bg-black/35 border border-white/10 flex items-center justify-center px-2 overflow-hidden">
                        {item.category === 'entry' && (
                          <div
                            className={`px-3 py-1 rounded-full text-[11px] truncate max-w-full flex items-center gap-1.5 ${
                              getEntryEffectConfig(item.id, user.vipTier).pillClass
                            }`}
                          >
                            <span>{getEntryEffectConfig(item.id, user.vipTier).emoji}</span>
                            <span className="truncate">{user.displayName}</span>
                          </div>
                        )}
                        {item.category === 'bubble' && (
                          <div className={`px-3 py-1.5 rounded-xl text-[11px] w-full truncate ${getChatBubbleClass(item.id)}`}>
                            <MessageSquare className="w-3 h-3 inline mr-1.5 text-[#F3CF65]" />
                            {user.displayName}: Royal hello!
                          </div>
                        )}
                        {item.category === 'mic_wave' && (
                          <span className={`w-12 h-12 rounded-full border-2 animate-pulse flex items-center justify-center ${getMicWaveRingClass(item.id)}`}>
                            <Waves className="w-5 h-5 text-white" />
                          </span>
                        )}
                        {item.category === 'personal_bg' && (
                          <div className={`w-full h-14 rounded-lg border flex items-center px-3 gap-2 ${getPersonalBgClass(item.id)}`}>
                            <Sparkles className="w-4 h-4 text-[#F3CF65]" />
                            <span className="text-[11px] font-semibold text-[#F3CF65] truncate">{item.name}</span>
                          </div>
                        )}
                        {item.category === 'room_bg' && (
                          <div className="relative w-full h-14 rounded-lg border border-white/20 overflow-hidden flex items-center justify-center">
                            <RoomThemeBackdrop themeId={item.id} preview />
                            <span className="relative z-10 text-[11px] font-bold text-white drop-shadow">{item.name}</span>
                          </div>
                        )}
                      </div>

                      <p className="text-[11px] text-[#BFA8E2] leading-snug">{item.description}</p>
                    </div>

                    <button
                      type="button"
                      disabled={busy || isEquipped}
                      onClick={() => handleBuiltinAction(item)}
                      className={`w-full min-h-[36px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-75 ${
                        isEquipped
                          ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                          : unlocked
                            ? isSvip
                              ? 'bg-[#F3CF65] text-[#1C0F00]'
                              : 'bg-[#A855F7] text-white'
                            : 'bg-[#D4AF37] text-[#09080D]'
                      }`}
                    >
                      {isEquipped ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> In Use
                        </>
                      ) : unlocked ? (
                        busy ? 'Applying...' : 'Equip'
                      ) : (
                        <>
                          <Coins className="w-3 h-3" /> {busy ? 'Unlocking...' : `${item.cost.toLocaleString()}`}
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Owner / Admin Add New Frame Form */}
          {subTab === 'add_frame' && canManageFrames && (
            <form onSubmit={handleCreateFrame} className="space-y-4">
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-black/40 border border-white/15">
                <AvatarWithFrame
                  avatarUrl={user.avatarUrl}
                  displayName={user.displayName}
                  frameId="custom:preview"
                  frameMeta={{
                    id: 'preview',
                    name: frameName || 'New Frame',
                    badgeLabel: badgeLabel || tier.toUpperCase(),
                    frameStyle,
                    primaryColor: selectedStyleObj.primary,
                    secondaryColor: selectedStyleObj.secondary,
                    animationStyle: frameAnim,
                    frameImageUrl: frameImageUrl || null,
                    membershipLevel: tier,
                  }}
                  size="lg"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#F3CF65]">
                    Live {tier.toUpperCase()} Frame Preview
                  </div>
                  <div className="text-sm font-bold text-white truncate">
                    {frameName || 'Untitled Frame'}
                  </div>
                  <div className="text-[11px] text-[#BFA8E2]">
                    Added directly to {tier.toUpperCase()} Frames for all users.
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#CBB6EB] mb-1">Frame Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={48}
                    value={frameName}
                    onChange={(e) => setFrameName(e.target.value)}
                    placeholder={isSvip ? 'e.g. Royal Dragon Gold' : 'e.g. Amethyst Crown'}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-sm text-white focus:outline-none focus:border-[#F3CF65]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#CBB6EB] mb-1">Badge Label</label>
                  <input
                    type="text"
                    maxLength={18}
                    value={badgeLabel}
                    onChange={(e) => setBadgeLabel(e.target.value)}
                    placeholder={tier.toUpperCase()}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-sm text-white focus:outline-none focus:border-[#F3CF65]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#CBB6EB] mb-1">Price (Coins, 0 = Free)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={priceCoins}
                    onChange={(e) => setPriceCoins(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-sm text-white focus:outline-none focus:border-[#F3CF65]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#CBB6EB] mb-1">Duration (Days, 0 = Lifetime)</label>
                  <input
                    type="number"
                    min={0}
                    value={durationDays}
                    onChange={(e) => setDurationDays(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-sm text-white focus:outline-none focus:border-[#F3CF65]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#CBB6EB] mb-1">Style Preset</label>
                  <select
                    value={frameStyle}
                    onChange={(e) => setFrameStyle(e.target.value as FrameStylePreset)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-sm text-white focus:outline-none focus:border-[#F3CF65]"
                  >
                    {STYLE_PRESETS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#CBB6EB] mb-1">Animation</label>
                  <select
                    value={frameAnim}
                    onChange={(e) =>
                      setFrameAnim(e.target.value as 'none' | 'shimmer' | 'pulse' | 'aurora' | 'crown_rain')
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-sm text-white focus:outline-none focus:border-[#F3CF65]"
                  >
                    {ANIM_OPTIONS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-semibold text-[#CBB6EB]">
                    Custom Frame Image URL (optional)
                  </label>
                  <button
                    type="button"
                    disabled={uploadingImg}
                    onClick={() => fileRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-[#F3CF65] inline-flex items-center gap-1"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    {uploadingImg ? 'Uploading...' : 'Upload Image'}
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setUploadingImg(true);
                      try {
                        const uploaded = await uploadCustomFrameMediaApi(file);
                        setFrameImageUrl(uploaded.frameImageUrl);
                        onNotify('Frame image loaded! Tap Save Frame to publish.');
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Unable to process image.');
                      } finally {
                        setUploadingImg(false);
                      }
                    }}
                  />
                </div>
                <input
                  type="text"
                  value={frameImageUrl}
                  onChange={(e) => setFrameImageUrl(e.target.value)}
                  placeholder="https://... or upload an image above"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-sm text-white focus:outline-none focus:border-[#F3CF65]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#CBB6EB] mb-1">Description (optional)</label>
                <input
                  type="text"
                  maxLength={160}
                  value={frameDesc}
                  onChange={(e) => setFrameDesc(e.target.value)}
                  placeholder={`Exclusive ${tier.toUpperCase()} luxury avatar frame`}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-sm text-white focus:outline-none focus:border-[#F3CF65]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSubTab('frames')}
                  className="min-h-[42px] px-4 rounded-xl bg-white/10 text-xs font-bold text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingFrame}
                  className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-[#F3CF65] to-[#D97706] text-[#1C0F00] text-xs font-black disabled:opacity-50"
                >
                  {creatingFrame ? 'Saving...' : `Save ${tier.toUpperCase()} Frame`}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
