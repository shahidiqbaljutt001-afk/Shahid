import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  Heart,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  claimBondMilestoneApi,
  createBondApi,
  fetchBondsApi,
  unbindBondApi,
} from '../services/api';
import type {
  BondCandidateUser,
  BondMilestoneDefinition,
  BondRecord,
  BondType,
  BondsOverviewResponse,
  UserProfile,
} from '../shared/types';
import { AvatarWithFrame } from './AvatarWithFrame';
import { DEFAULT_USER_DECORATIONS } from '../shared/decorations';

const HERO_BANNER_IMG = '/src/assets/images/bonds_hero_banner_1797756465546.jpg';

interface BondsHubViewProps {
  user: UserProfile;
  initialTab?: BondType;
  onUserUpdated: (user: UserProfile) => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n % 1_000 === 0 ? 0 : 1)}K`;
  return n.toLocaleString();
}

function getCountdownParts(targetIso: string | null) {
  const targetMs = targetIso ? new Date(targetIso).getTime() : Date.now() + 12 * 86400_000;
  const diff = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const minutes = Math.floor((diff % 3600) / 60);
  const seconds = diff % 60;
  return {
    days: String(days).padStart(2, '0'),
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
  };
}

export const BondsHubView: React.FC<BondsHubViewProps> = ({
  user,
  initialTab = 'cp',
  onUserUpdated,
  onBack,
  onNotify,
}) => {
  const [activeType, setActiveType] = useState<BondType>(initialTab);
  const [activeSlot, setActiveSlot] = useState<1 | 2 | 3>(1);
  const [overview, setOverview] = useState<BondsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [tickerIdx, setTickerIdx] = useState(0);
  const [tick, setTick] = useState(0);

  // Partner picker modal
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPartner, setSelectedPartner] = useState<BondCandidateUser | null>(null);
  const [binding, setBinding] = useState(false);
  const [unbinding, setUnbinding] = useState(false);
  const [claimingTier, setClaimingTier] = useState<number | null>(null);
  const [confirmUnbindBond, setConfirmUnbindBond] = useState<BondRecord | null>(null);

  const dec = { ...DEFAULT_USER_DECORATIONS, ...(user.decorations || {}) };

  const loadOverview = useCallback(
    async (query = '', isManual = false) => {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await fetchBondsApi(query);
        setOverview(res);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Unable to load bonds right now.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    loadOverview('');
  }, [loadOverview]);

  useEffect(() => {
    setActiveType(initialTab);
    setActiveSlot(1);
  }, [initialTab]);

  // Live countdown timer
  useEffect(() => {
    const t = window.setInterval(() => setTick((x) => x + 1), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Rotate top gift highlight ribbon
  useEffect(() => {
    const len = overview?.recentWins?.length || 0;
    if (len < 2) return;
    const t = window.setInterval(() => setTickerIdx((i) => (i + 1) % len), 4500);
    return () => window.clearInterval(t);
  }, [overview?.recentWins?.length]);

  const countdown = useMemo(
    () => getCountdownParts(overview?.seasonEndsAt || null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [overview?.seasonEndsAt, tick]
  );

  const bindCost = overview?.bindCostCoins ?? 1_000_000;
  const typeLabel = activeType === 'cp' ? 'CP' : activeType === 'brother' ? 'Brother' : 'Sister';

  const currentBond = useMemo(() => {
    const list = overview?.bonds || [];
    return (
      list.find(
        (b) => b.bondType === activeType && b.slotNumber === activeSlot && b.creatorId === user.id
      ) ||
      list.find((b) => b.bondType === activeType && b.slotNumber === activeSlot) ||
      null
    );
  }, [overview?.bonds, activeType, activeSlot, user.id]);

  const activeMilestones: BondMilestoneDefinition[] = useMemo(() => {
    return overview?.milestones?.[activeType] || [];
  }, [overview?.milestones, activeType]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = overview?.candidates || [];
    if (!q) return list;
    return list.filter(
      (c) => c.displayName.toLowerCase().includes(q) || c.username.toLowerCase().includes(q)
    );
  }, [overview?.candidates, searchQuery]);

  const handleConfirmBind = async () => {
    if (!selectedPartner) return;
    if (user.coins < bindCost) {
      onNotify(`Need ${bindCost.toLocaleString()} Royal Coins to bind ${typeLabel}${activeSlot}.`);
      return;
    }
    setBinding(true);
    try {
      const res = await createBondApi({
        bondType: activeType,
        slotNumber: activeSlot,
        partnerId: selectedPartner.id,
      });
      onUserUpdated(res.user);
      setPickerOpen(false);
      setSelectedPartner(null);
      setSearchQuery('');
      onNotify(`Bound ${typeLabel}${activeSlot} with ${res.bond.partner.displayName}! (-1M Coins)`);
      await loadOverview('', true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create bond.');
    } finally {
      setBinding(false);
    }
  };

  const handleUnbind = async (bond: BondRecord) => {
    setUnbinding(true);
    try {
      await unbindBondApi(bond.id);
      setConfirmUnbindBond(null);
      onNotify(`Unbound ${typeLabel}${bond.slotNumber} slot.`);
      await loadOverview('', true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to unbind slot.');
    } finally {
      setUnbinding(false);
    }
  };

  const handleClaim = async (bond: BondRecord, tier: BondMilestoneDefinition) => {
    setClaimingTier(tier.tierCoins);
    try {
      const res = await claimBondMilestoneApi(bond.id, tier.tierCoins);
      onUserUpdated(res.user);
      onNotify(`Claimed ${tier.label} reward: +${res.bonusCoins.toLocaleString()} Royal Coins!`);
      await loadOverview('', true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Reward not unlocked yet.');
    } finally {
      setClaimingTier(null);
    }
  };

  const activeTicker = overview?.recentWins?.[tickerIdx] || null;

  return (
    <div className="min-h-[calc(100dvh-4rem)] pb-28 md:pb-14 bg-gradient-to-b from-[#1F0747] via-[#12042B] to-[#080214] text-white">
      {/* Top Bar matching reference recording */}
      <div className="sticky top-0 z-20 bg-[#2C0963]/95 backdrop-blur-md border-b border-fuchsia-400/25">
        <div className="max-w-lg mx-auto px-3 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Me"
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <h1 className="font-display text-lg font-bold tracking-wide text-white truncate">
            {activeType === 'cp' ? 'Royal CP' : 'Brother and Sister'}
          </h1>

          <button
            type="button"
            onClick={() => void loadOverview('', true)}
            aria-label="Refresh bonds"
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-3.5 pt-3 space-y-4">
        {/* Top Live Gift Banner Ticker */}
        {activeTicker && (
          <div className="mx-auto max-w-sm px-3 py-1.5 rounded-full bg-gradient-to-r from-[#0F766E]/90 via-[#047857]/90 to-[#065F46]/90 border border-[#F3CF65]/70 shadow-lg flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={activeTicker.avatarUrl}
                alt={activeTicker.displayName}
                className="w-7 h-7 rounded-full object-cover border border-[#F3CF65]"
              />
              <span className="text-xs font-semibold text-white truncate">
                {activeTicker.displayName} · {activeTicker.label}
              </span>
            </div>
            <span className="text-xs font-mono-num font-black text-[#FDE047] shrink-0">
              +{activeTicker.amount.toLocaleString()}
            </span>
          </div>
        )}

        {/* Hero Anime Banner + Live Countdown */}
        <div className="relative rounded-3xl overflow-hidden border border-fuchsia-400/40 shadow-[0_12px_40px_rgba(168,85,247,0.35)]">
          <img
            src={HERO_BANNER_IMG}
            alt="Royal CP and Brother & Sister Banner"
            className="w-full h-56 sm:h-64 object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#1A0538]/40 via-transparent to-[#12042B]/95" />

          {/* Stylized Banner Title */}
          <div className="absolute top-3 inset-x-0 text-center px-3">
            <div className="font-display text-3xl sm:text-4xl font-black tracking-wide bg-gradient-to-r from-[#67E8F9] via-[#E879F9] to-[#F3CF65] bg-clip-text text-transparent drop-shadow-[0_3px_12px_rgba(0,0,0,0.85)]">
              {activeType === 'cp' ? 'Royal CP' : 'Brother & Sister'}
            </div>
            <div className="mt-1 inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-black/55 border border-[#F3CF65]/50 text-[11px] font-bold text-[#FDE047]">
              <Coins className="w-3.5 h-3.5" />
              Create Any Bond · {formatCompact(bindCost)} Coins
            </div>
          </div>

          {/* Floating Countdown Box matching recording */}
          <div className="relative -mt-12 mx-3 mb-3 rounded-2xl bg-gradient-to-r from-[#2D0E66]/95 via-[#4A1178]/95 to-[#6D106A]/95 border border-cyan-300/45 shadow-xl px-4 py-3">
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { value: countdown.days, label: 'Days' },
                { value: countdown.hours, label: 'Hours' },
                { value: countdown.minutes, label: 'Minutes' },
                { value: countdown.seconds, label: 'Seconds' },
              ].map((item) => (
                <div key={item.label} className="space-y-0.5">
                  <div className="font-mono-num text-xl sm:text-2xl font-black text-white">
                    {item.value}
                  </div>
                  <div className="text-[11px] text-[#E9D5FF]">{item.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Mode Switcher: CP | Brother | Sister */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-[#13062C] border border-white/15">
          {([
            { id: 'cp', label: 'CP', activeCls: 'from-[#F43F5E] to-[#A855F7]' },
            { id: 'brother', label: 'Brother', activeCls: 'from-[#06B6D4] to-[#6366F1]' },
            { id: 'sister', label: 'Sister', activeCls: 'from-[#EC4899] to-[#8B5CF6]' },
          ] as Array<{ id: BondType; label: string; activeCls: string }>).map((tab) => {
            const active = activeType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveType(tab.id);
                  setActiveSlot(1);
                }}
                className={`min-h-[42px] rounded-full text-sm font-bold transition-all ${
                  active
                    ? `bg-gradient-to-r ${tab.activeCls} text-white shadow-lg`
                    : 'text-[#CBB6EB] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Slot Selector Pills: 1 / 2 / 3 */}
        <div className="grid grid-cols-3 gap-2">
          {([1, 2, 3] as const).map((slot) => {
            const isSelected = activeSlot === slot;
            const slotFilled = Boolean(
              overview?.bonds?.some(
                (b) => b.bondType === activeType && b.slotNumber === slot
              )
            );
            return (
              <button
                key={slot}
                type="button"
                onClick={() => setActiveSlot(slot)}
                className={`min-h-[38px] px-2 rounded-full border text-xs font-bold flex items-center justify-center gap-1 transition-all ${
                  isSelected
                    ? activeType === 'brother'
                      ? 'bg-[#1D1147] border-cyan-400 text-white shadow-[0_0_16px_rgba(34,211,238,0.45)]'
                      : 'bg-[#2B0C45] border-fuchsia-400 text-white shadow-[0_0_16px_rgba(232,121,249,0.45)]'
                    : 'bg-[#120729]/80 border-white/15 text-[#A89EC0] hover:text-white'
                }`}
              >
                <Sparkles className="w-3 h-3 text-[#F3CF65]" />
                <span>
                  {typeLabel}
                  {slot}
                </span>
                {slotFilled && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* Main Bonding Card */}
        <section
          className={`relative rounded-3xl p-5 border-2 shadow-2xl overflow-hidden ${
            activeType === 'brother'
              ? 'bg-gradient-to-b from-[#172566] via-[#26125A] to-[#4C0D4A] border-cyan-400/50'
              : activeType === 'sister'
                ? 'bg-gradient-to-b from-[#3B0F63] via-[#511068] to-[#7D1154] border-pink-400/55'
                : 'bg-gradient-to-b from-[#450A46] via-[#2F0957] to-[#1A063B] border-[#F3CF65]/55'
          }`}
        >
          {/* Current Coins Badge */}
          <div className="flex items-center justify-between text-xs mb-4">
            <span className="px-2.5 py-1 rounded-full bg-black/40 border border-white/15 font-bold text-[#E9D5FF]">
              {typeLabel} Slot {activeSlot}
            </span>
            <span className="inline-flex items-center gap-1 font-mono-num font-bold text-[#FDE047]">
              <Coins className="w-3.5 h-3.5" />
              {user.coins.toLocaleString()}
            </span>
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-[#E9D5FF]">Loading bond slot...</div>
          ) : (
            <div className="flex flex-col items-center gap-5">
              {/* Dual Avatars + Center Emblem */}
              <div className="flex items-center justify-center gap-4 sm:gap-6 w-full">
                {/* Caller Avatar */}
                <div className="flex flex-col items-center gap-1.5 min-w-0 w-24">
                  <AvatarWithFrame
                    avatarUrl={user.avatarUrl}
                    displayName={user.displayName}
                    frameId={dec.frame}
                    frameMeta={user.activeFrameMeta}
                    micWaveId={dec.micWave}
                    size="md"
                  />
                  <span className="text-xs font-bold text-white truncate max-w-full">
                    {user.displayName}
                  </span>
                </div>

                {/* Glowing Bond Emblem */}
                <div
                  className={`w-16 h-16 sm:w-18 sm:h-18 rounded-full flex items-center justify-center border-2 shadow-2xl shrink-0 ${
                    activeType === 'cp'
                      ? 'bg-gradient-to-br from-[#F43F5E] via-[#EC4899] to-[#F59E0B] border-[#FDE047]'
                      : activeType === 'brother'
                        ? 'bg-gradient-to-br from-[#06B6D4] to-[#EC4899] border-cyan-200'
                        : 'bg-gradient-to-br from-[#EC4899] to-[#A855F7] border-pink-200'
                  }`}
                >
                  {activeType === 'cp' ? (
                    <Heart className="w-8 h-8 text-white fill-white/80 drop-shadow" />
                  ) : (
                    <Users className="w-8 h-8 text-white drop-shadow" />
                  )}
                </div>

                {/* Partner Avatar or Empty Slot */}
                {currentBond ? (
                  <div className="flex flex-col items-center gap-1.5 min-w-0 w-24">
                    <AvatarWithFrame
                      avatarUrl={currentBond.partner.avatarUrl}
                      displayName={currentBond.partner.displayName}
                      frameId={undefined}
                      size="md"
                    />
                    <span className="text-xs font-bold text-white truncate max-w-full">
                      {currentBond.partner.displayName}
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPartner(null);
                      setSearchQuery('');
                      setPickerOpen(true);
                    }}
                    className="flex flex-col items-center gap-1.5 min-w-0 w-24 group"
                  >
                    <div className="w-16 h-16 rounded-full bg-[#3A1B08]/75 border-2 border-dashed border-[#F3CF65]/70 flex items-center justify-center group-hover:scale-105 transition-transform">
                      <Plus className="w-7 h-7 text-[#F3CF65]" />
                    </div>
                    <span className="text-xs font-semibold text-[#FDE047]">Select Partner</span>
                  </button>
                )}
              </div>

              {/* Action Buttons */}
              {currentBond ? (
                <div className="w-full space-y-2.5 text-center">
                  <div className="text-xs text-[#E9D5FF]">
                    Gifted together since bonding:{' '}
                    <span className="font-mono-num font-bold text-[#FDE047]">
                      {currentBond.giftTotal.toLocaleString()} coins
                    </span>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <span className="px-4 py-2 rounded-full bg-emerald-950/70 border border-emerald-400/50 text-xs font-bold text-emerald-200 inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      {typeLabel}
                      {activeSlot} Bound
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmUnbindBond(currentBond)}
                      className="px-3.5 py-2 rounded-full bg-rose-950/60 hover:bg-rose-900/70 border border-rose-400/40 text-xs font-bold text-rose-200 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Unbind
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPartner(null);
                    setSearchQuery('');
                    setPickerOpen(true);
                  }}
                  className="min-h-[46px] px-8 rounded-full bg-gradient-to-r from-[#A855F7] via-[#EC4899] to-[#F59E0B] hover:brightness-110 text-white text-sm font-bold shadow-[0_0_24px_rgba(236,72,153,0.5)] inline-flex items-center justify-center gap-2 transition-transform active:scale-95"
                >
                  <Coins className="w-4 h-4 text-[#FEF08A]" />
                  <span>
                    Bind {typeLabel} ({formatCompact(bindCost)} Coins)
                  </span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* Milestone Reward Cards: 10M & 50M matching recording */}
        <div className="space-y-4">
          {activeMilestones.map((tier) => {
            const giftTotal = currentBond?.giftTotal || 0;
            const pct = Math.min(100, Math.round((giftTotal / tier.tierCoins) * 100));
            const isClaimed = Boolean(currentBond?.claimedTiers.includes(tier.tierCoins));
            const canClaim = Boolean(currentBond) && giftTotal >= tier.tierCoins && !isClaimed;

            return (
              <section
                key={tier.tierCoins}
                className="relative rounded-3xl p-4 pt-6 bg-gradient-to-br from-[#2B1B7D]/95 via-[#61159C]/95 to-[#B51783]/90 border-2 border-cyan-300/45 shadow-xl space-y-4"
              >
                {/* Top Tier Pill Badge */}
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-6 py-1 rounded-full bg-gradient-to-r from-[#38BDF8] to-[#EC4899] border border-white/60 shadow-lg text-sm font-black tracking-wider text-white">
                  {tier.label}
                </div>

                {/* Two Reward Artwork Boxes */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  {tier.rewards.map((reward) => (
                    <div
                      key={reward.id}
                      className="rounded-2xl bg-[#110830]/75 border border-fuchsia-300/45 p-2.5 flex flex-col items-center text-center gap-1.5"
                    >
                      <div className="w-20 h-20 rounded-xl overflow-hidden border border-[#F3CF65]/50 shadow-md">
                        <img
                          src={reward.imageUrl}
                          alt={reward.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="text-xs font-bold text-white leading-tight">{reward.name}</div>
                      <div className="text-[10px] text-[#E9D5FF]">{reward.subtitle}</div>
                    </div>
                  ))}
                </div>

                {/* Progress Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[#F5D0FE] tabular-nums">
                    <span>Gift Progress</span>
                    <span>
                      {formatCompact(giftTotal)} / {tier.label}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-black/40 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#38BDF8] via-[#E879F9] to-[#FDE047] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Receive Button */}
                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={!canClaim || claimingTier === tier.tierCoins}
                    onClick={() => currentBond && void handleClaim(currentBond, tier)}
                    className={`min-h-[42px] px-10 rounded-full text-sm font-bold shadow-lg transition-all ${
                      isClaimed
                        ? 'bg-emerald-700/80 text-emerald-100 cursor-default'
                        : canClaim
                          ? 'bg-gradient-to-r from-[#F3CF65] to-[#F59E0B] text-[#09080D] hover:brightness-110'
                          : 'bg-white/25 text-white/75 cursor-not-allowed'
                    }`}
                  >
                    {isClaimed
                      ? 'Received ✓'
                      : claimingTier === tier.tierCoins
                        ? 'Claiming...'
                        : 'Receive'}
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      </div>

      {/* Partner Picker & 1M Coin Confirmation Modal */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setPickerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#160A33] border border-[#D4AF37]/45 overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[#F3CF65]">
                  Bind {typeLabel}
                  {activeSlot}
                </h2>
                <p className="text-[11px] text-[#CBB6EB]">
                  Choose a partner · Cost: <strong className="text-[#FDE047]">1,000,000 Coins</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 flex-1 min-h-0 flex flex-col">
              <div className="relative shrink-0">
                <Search className="w-4 h-4 text-[#A89EC0] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                  }}
                  placeholder="Search Royal Jutt member name or ID..."
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#0B0417] border border-white/15 text-xs text-white placeholder-[#7A6A9B] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
                {filteredCandidates.length === 0 ? (
                  <p className="text-xs text-[#A89EC0] text-center py-6">
                    No matching members found.
                  </p>
                ) : (
                  filteredCandidates.map((cand) => {
                    const selected = selectedPartner?.id === cand.id;
                    return (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => setSelectedPartner(cand)}
                        className={`w-full p-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-all ${
                          selected
                            ? 'bg-[#D4AF37]/20 border-[#F3CF65]'
                            : 'bg-[#0C051C] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={cand.avatarUrl}
                            alt={cand.displayName}
                            className="w-10 h-10 rounded-full object-cover border border-white/20 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {cand.displayName}
                            </div>
                            <div className="text-[11px] text-[#A89EC0] truncate">
                              @{cand.username}
                            </div>
                          </div>
                        </div>
                        {selected && (
                          <CheckCircle2 className="w-5 h-5 text-[#F3CF65] shrink-0" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="pt-2 border-t border-white/10 shrink-0 space-y-2">
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="text-[#CBB6EB]">Your balance: {user.coins.toLocaleString()}</span>
                  <span className="font-mono-num font-bold text-[#FDE047]">
                    Cost: {bindCost.toLocaleString()}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!selectedPartner || binding || user.coins < bindCost}
                  onClick={() => void handleConfirmBind()}
                  className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F59E0B] text-[#09080D] text-sm font-bold disabled:opacity-50"
                >
                  {binding
                    ? 'Creating Bond...'
                    : user.coins < bindCost
                      ? 'Need 1,000,000 Royal Coins'
                      : selectedPartner
                        ? `Bind ${typeLabel}${activeSlot} with ${selectedPartner.displayName} (-1M)`
                        : 'Select a Partner Above'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Unbind Modal */}
      {confirmUnbindBond && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setConfirmUnbindBond(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#160A33] border border-rose-500/40 p-5 space-y-4 shadow-2xl"
          >
            <h3 className="font-display text-lg font-bold text-white">
              Unbind {typeLabel}
              {confirmUnbindBond.slotNumber}?
            </h3>
            <p className="text-xs text-[#CBB6EB]">
              Unbinding removes {confirmUnbindBond.partner.displayName} from this slot and resets slot gift progress. Coins spent to bind are not refunded.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmUnbindBond(null)}
                className="min-h-[42px] rounded-xl bg-white/10 text-xs font-bold text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={unbinding}
                onClick={() => void handleUnbind(confirmUnbindBond)}
                className="min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white disabled:opacity-50"
              >
                {unbinding ? 'Unbinding...' : 'Unbind Slot'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
