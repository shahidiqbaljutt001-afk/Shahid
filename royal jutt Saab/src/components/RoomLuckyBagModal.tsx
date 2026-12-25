import React, { useEffect, useState } from 'react';
import { Coins, Gift, Sparkles, Timer, X } from 'lucide-react';
import type { RoomLuckyBagState, UserProfile } from '../shared/types';
import {
  claimRoomLuckyBagApi,
  createRoomLuckyBagApi,
  fetchRoomLuckyBagsApi,
} from '../services/api';

interface RoomLuckyBagBannerProps {
  bags: RoomLuckyBagState[];
  currentUserId: string;
  onOpen: () => void;
}

export const RoomLuckyBagBanner: React.FC<RoomLuckyBagBannerProps> = ({
  bags,
  currentUserId,
  onOpen,
}) => {
  const active = bags.filter((b) => b.status === 'active' && b.remainingSlots > 0);
  if (active.length === 0) return null;
  const top = active[0];
  const alreadyClaimed = top.claims.some((c) => c.userId === currentUserId);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full min-h-[42px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-600/90 via-amber-500/90 to-rose-600/90 border border-[#FDE047]/65 shadow-[0_6px_18px_rgba(244,63,94,0.35)] flex items-center justify-between gap-2 text-left active:scale-[0.99] transition-transform"
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-7 h-7 rounded-lg bg-black/25 flex items-center justify-center shrink-0">
          <Gift className="w-4 h-4 text-[#FEF08A]" />
        </span>
        <div className="min-w-0">
          <div className="text-[11px] font-extrabold text-white truncate">
            Lucky Bag · {top.remainingCoins.toLocaleString()} coins left
          </div>
          <div className="text-[10px] text-white/90 truncate">
            {top.creatorName} · {top.remainingSlots}/{top.totalSlots} slots
          </div>
        </div>
      </div>
      <span className="px-2.5 py-1 rounded-lg bg-[#09080D]/75 text-[#FDE047] text-[10px] font-extrabold uppercase shrink-0">
        {alreadyClaimed ? 'View' : 'Claim'}
      </span>
    </button>
  );
};

interface RoomLuckyBagModalProps {
  open: boolean;
  roomId: string;
  user: UserProfile;
  bags: RoomLuckyBagState[];
  onClose: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onBagsUpdated: (bags: RoomLuckyBagState[]) => void;
  onNotify: (msg: string) => void;
}

export const RoomLuckyBagModal: React.FC<RoomLuckyBagModalProps> = ({
  open,
  roomId,
  user,
  bags,
  onClose,
  onUserUpdated,
  onBagsUpdated,
  onNotify,
}) => {
  const [tab, setTab] = useState<'active' | 'create'>('active');
  const [totalCoins, setTotalCoins] = useState('500');
  const [totalSlots, setTotalSlots] = useState('5');
  const [message, setMessage] = useState('Good luck everyone!');
  const [busy, setBusy] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [lastReward, setLastReward] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setLastReward(null);
    void fetchRoomLuckyBagsApi(roomId)
      .then((res) => onBagsUpdated(res.luckyBags))
      .catch(() => undefined);
  }, [open, roomId]);

  if (!open) return null;

  const handleCreate = async () => {
    const coins = Math.floor(Number(totalCoins) || 0);
    const slots = Math.floor(Number(totalSlots) || 0);
    if (coins < 100) {
      onNotify('Minimum Lucky Bag amount is 100 coins.');
      return;
    }
    if (slots < 1 || slots > 50) {
      onNotify('Slots must be between 1 and 50.');
      return;
    }
    setBusy(true);
    try {
      const res = await createRoomLuckyBagApi(roomId, {
        totalCoins: coins,
        totalSlots: slots,
        message: message.trim() || 'Good luck everyone!',
      });
      onUserUpdated(res.user);
      const next = await fetchRoomLuckyBagsApi(roomId);
      onBagsUpdated(next.luckyBags);
      setTab('active');
      onNotify(`Lucky Bag dropped with ${coins.toLocaleString()} coins!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to drop Lucky Bag.');
    } finally {
      setBusy(false);
    }
  };

  const handleClaim = async (bagId: string) => {
    setClaimingId(bagId);
    try {
      const res = await claimRoomLuckyBagApi(roomId, bagId);
      onUserUpdated(res.user);
      setLastReward(res.claimedAmount);
      const next = await fetchRoomLuckyBagsApi(roomId);
      onBagsUpdated(next.luckyBags);
      onNotify(`You claimed ${res.claimedAmount.toLocaleString()} coins!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to claim Lucky Bag.');
    } finally {
      setClaimingId(null);
    }
  };

  const activeBags = bags.filter((b) => b.status === 'active');
  const pastBags = bags.filter((b) => b.status !== 'active').slice(0, 6);

  return (
    <div
      className="fixed inset-0 z-[72] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-gradient-to-b from-[#2A103D] via-[#19092C] to-[#0E041C] border border-[#D4AF37]/45 text-white shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden"
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Gift className="w-5 h-5 text-[#FDE047]" />
            <div>
              <h3 className="text-base font-bold text-[#FDE047]">Lucky Bag</h3>
              <p className="text-[11px] text-[#C4B5FD]">
                Balance: <span className="font-mono-num text-white">{(user.coins ?? 0).toLocaleString()}</span> coins
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Lucky Bag"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pt-3 flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab('active')}
            className={`flex-1 min-h-[40px] rounded-xl text-xs font-bold ${
              tab === 'active'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D]'
                : 'bg-white/10 text-[#E9D5FF]'
            }`}
          >
            Active Bags ({activeBags.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('create')}
            className={`flex-1 min-h-[40px] rounded-xl text-xs font-bold ${
              tab === 'create'
                ? 'bg-gradient-to-r from-rose-500 to-amber-500 text-white'
                : 'bg-white/10 text-[#E9D5FF]'
            }`}
          >
            Drop a Bag
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3">
          {lastReward !== null && (
            <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400/45 p-3 text-center">
              <div className="text-xs text-emerald-200 flex items-center justify-center gap-1">
                <Sparkles className="w-4 h-4" />
                Congratulations!
              </div>
              <div className="text-xl font-extrabold font-mono-num text-[#FDE047] mt-0.5">
                +{lastReward.toLocaleString()} Coins
              </div>
            </div>
          )}

          {tab === 'create' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-[#E9D5FF]">Total Coins</span>
                  <input
                    type="number"
                    min={100}
                    max={5000000}
                    value={totalCoins}
                    onChange={(e) => setTotalCoins(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#0D0520] border border-white/20 text-sm font-mono-num text-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-[#E9D5FF]">Winners (1–50)</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={totalSlots}
                    onChange={(e) => setTotalSlots(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#0D0520] border border-white/20 text-sm font-mono-num text-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[500, 1000, 5000, 10000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setTotalCoins(String(amt))}
                    className="px-3 min-h-[34px] rounded-lg bg-white/10 hover:bg-white/20 text-xs font-mono-num font-semibold text-[#FDE047]"
                  >
                    {amt.toLocaleString()}
                  </button>
                ))}
              </div>
              <label className="space-y-1 block">
                <span className="text-[11px] font-semibold text-[#E9D5FF]">Blessing Message</span>
                <input
                  type="text"
                  maxLength={80}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#0D0520] border border-white/20 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreate()}
                className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-rose-500 via-amber-500 to-rose-500 text-sm font-extrabold text-white shadow-lg disabled:opacity-60"
              >
                {busy ? 'Dropping...' : `Drop Lucky Bag (${(Math.floor(Number(totalCoins) || 0)).toLocaleString()} coins)`}
              </button>
              <p className="text-[10px] text-[#9C92B6] text-center">
                Unclaimed coins are automatically refunded when the bag expires.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {activeBags.length === 0 ? (
                <div className="rounded-2xl bg-[#0D0520] border border-white/10 p-6 text-center space-y-2">
                  <Gift className="w-8 h-8 text-[#D4AF37]/70 mx-auto" />
                  <p className="text-xs text-[#C4B5FD]">No active Lucky Bags right now.</p>
                  <button
                    type="button"
                    onClick={() => setTab('create')}
                    className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold"
                  >
                    Drop the First Bag
                  </button>
                </div>
              ) : (
                activeBags.map((bag) => {
                  const claimed = bag.claims.find((c) => c.userId === user.id);
                  const expiresMin = Math.max(
                    0,
                    Math.ceil((new Date(bag.expiresAt).getTime() - Date.now()) / 60000)
                  );
                  return (
                    <div
                      key={bag.id}
                      className="rounded-2xl bg-gradient-to-br from-rose-950/80 to-[#140729] border border-amber-400/35 p-3 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={bag.creatorAvatarUrl}
                            alt={bag.creatorName}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover border border-[#D4AF37]/60 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{bag.creatorName}</div>
                            <div className="text-[11px] text-[#FDE047] truncate">{bag.message}</div>
                          </div>
                        </div>
                        <span className="text-[10px] text-[#C4B5FD] inline-flex items-center gap-1 shrink-0">
                          <Timer className="w-3 h-3" />
                          {expiresMin}m
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 font-mono-num text-[#FDE047] font-bold">
                          <Coins className="w-3.5 h-3.5" />
                          {bag.remainingCoins.toLocaleString()} / {bag.totalCoins.toLocaleString()}
                        </span>
                        <span className="text-[#C4B5FD] tabular-nums">
                          {bag.remainingSlots} / {bag.totalSlots} slots left
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(claimed) || bag.remainingSlots <= 0 || claimingId === bag.id}
                        onClick={() => void handleClaim(bag.id)}
                        className={`w-full min-h-[42px] rounded-xl text-xs font-extrabold ${
                          claimed
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                            : 'bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D]'
                        } disabled:opacity-75`}
                      >
                        {claimed
                          ? `Claimed +${claimed.amount.toLocaleString()} coins`
                          : claimingId === bag.id
                            ? 'Claiming...'
                            : 'Open Lucky Bag'}
                      </button>

                      {bag.claims.length > 0 && (
                        <div className="pt-1.5 border-t border-white/10 space-y-1 max-h-24 overflow-y-auto">
                          {bag.claims.slice(0, 5).map((c) => (
                            <div key={c.userId} className="flex items-center justify-between text-[10px]">
                              <span className="text-[#E9D5FF] truncate">{c.displayName}</span>
                              <span className="font-mono-num font-bold text-[#FDE047]">
                                +{c.amount.toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}

              {pastBags.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <div className="text-[11px] font-bold text-[#9C92B6]">Recent History</div>
                  {pastBags.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-xl bg-white/5 px-3 py-2 flex items-center justify-between text-[11px]"
                    >
                      <span className="truncate text-[#E9D5FF]">
                        {b.creatorName} · {b.totalCoins.toLocaleString()} coins
                      </span>
                      <span className="text-[10px] uppercase font-bold text-[#9C92B6] shrink-0">
                        {b.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
