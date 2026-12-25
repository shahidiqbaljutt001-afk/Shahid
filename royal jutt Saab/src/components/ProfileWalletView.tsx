import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Crown,
  Eye,
  Gift,
  ImagePlus,
  Lock,
  LogOut,
  MessageSquare,
  Palette,
  Save,
  Sparkles,
  Trash2,
  Trophy,
  Waves,
} from 'lucide-react';
import {
  claimDailyBonus,
  deleteMyAccountApi,
  fetchWallet,
  logoutUser,
  updateProfile,
  uploadProfileAvatar,
} from '../services/api';
import {
  DECORATION_CATALOG,
  DEFAULT_USER_DECORATIONS,
  getChatBubbleClass,
  getEntryEffectConfig,
  getMicWaveRingClass,
  getPersonalBgClass,
  isDecorationUnlockedForUser,
  type DecorationCategory,
  type DecorationItem,
} from '../shared/decorations';
import {
  AVATAR_OPTIONS,
  DEFAULT_COIN_EXCHANGE_SETTINGS,
  ROLE_LABELS,
  type CoinExchangeRecord,
  type CoinExchangeSettings,
  type CoinTransactionRecord,
  type CustomFrameDefinition,
  type FrameOwnershipInfo,
  type UserProfile,
} from '../shared/types';
import { AvatarWithFrame } from './AvatarWithFrame';
import { DualCoinWalletSection } from './DualCoinWalletSection';
import { FrameShopView } from './FrameShopView';
import { PersonalPageModal } from './PersonalPageModal';
import { RoomThemeBackdrop } from './RoomThemeBackdrop';
import { PayPalCoinStore } from './PayPalCoinStore';

interface ProfileWalletViewProps {
  user: UserProfile;
  mode?: 'profile' | 'wallet';
  initialTab?: DecorationCategory;
  onUserUpdated: (user: UserProfile) => void;
  onLoggedOut: () => void;
  onNotify: (msg: string) => void;
}

export const ProfileWalletView: React.FC<ProfileWalletViewProps> = ({
  user,
  mode = 'profile',
  onUserUpdated,
  onLoggedOut,
  onNotify,
}) => {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [bio, setBio] = useState(user.bio);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl);
  const [saving, setSaving] = useState(false);

  const [canClaimDaily, setCanClaimDaily] = useState(false);
  const [dailyRewardAmount, setDailyRewardAmount] = useState(1000000);
  const [dailyRewardEnabled, setDailyRewardEnabled] = useState(true);
  const [history, setHistory] = useState<CoinTransactionRecord[]>([]);
  const [exchangeSettings, setExchangeSettings] = useState<CoinExchangeSettings>({
    ...DEFAULT_COIN_EXCHANGE_SETTINGS,
  });
  const [exchangeHistory, setExchangeHistory] = useState<CoinExchangeRecord[]>([]);
  const [claiming, setClaiming] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const [showPersonalPage, setShowPersonalPage] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarFileRef = useRef<HTMLInputElement | null>(null);

  const dec = { ...DEFAULT_USER_DECORATIONS, ...(user.decorations || {}) };

  const loadWallet = async () => {
    try {
      const data = await fetchWallet();
      setCanClaimDaily(data.canClaimDaily);
      setDailyRewardAmount(data.dailyRewardAmount);
      setDailyRewardEnabled(data.dailyRewardEnabled);
      setHistory(data.history);
      if (data.exchangeSettings) {
        setExchangeSettings(data.exchangeSettings);
      }
      if (Array.isArray(data.exchangeHistory)) {
        setExchangeHistory(data.exchangeHistory);
      }
      if (data.ownCoins !== user.coins || data.exchangeCoins !== (user.exchangeCoins || 0)) {
        onUserUpdated({ ...user, coins: data.ownCoins, exchangeCoins: data.exchangeCoins });
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load your wallet.');
    }
  };

  useEffect(() => {
    if (mode !== 'wallet') return;
    void loadWallet();
  }, [mode, user.coins, user.exchangeCoins]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await updateProfile({ displayName, bio, avatarUrl });
      onUserUpdated(res.user);
      onNotify('Profile updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save profile');
    } finally {
      setSaving(false);
    }
  };

  const handleClaimDaily = async () => {
    setClaiming(true);
    try {
      const res = await claimDailyBonus();
      onUserUpdated(res.user);
      setCanClaimDaily(false);
      onNotify(`Claimed +${res.awarded.toLocaleString()} Royal Coins!`);
      loadWallet();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to claim daily bonus');
    } finally {
      setClaiming(false);
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    onLoggedOut();
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeletingAccount(true);
    try {
      await deleteMyAccountApi(deletePassword);
      setShowDeleteModal(false);
      onNotify('Your account has been permanently deleted.');
      onLoggedOut();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete account.');
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="w-full min-w-0 max-w-5xl mx-auto px-4 sm:px-6 pb-24 md:pb-12 space-y-6 overflow-x-clip">
      {/* Top Personal Banner Summary (uses live Personal Background & Frame) */}
      <div
        className={`p-5 sm:p-6 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl ${getPersonalBgClass(
          dec.personalBg
        )}`}
      >
        <div className="flex min-w-0 items-center gap-4">
          <AvatarWithFrame
            avatarUrl={user.avatarUrl}
            displayName={user.displayName}
            frameId={dec.frame}
            frameMeta={user.activeFrameMeta}
            micWaveId={dec.micWave}
            size="lg"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h1 className="max-w-full break-words font-display text-xl sm:text-2xl font-bold text-[#F3CF65]">{user.displayName}</h1>
              {user.vipTier !== 'none' && (
                <span className="px-2 py-0.5 rounded bg-[#D4AF37] text-[#09080D] text-[10px] font-bold uppercase inline-flex items-center gap-1">
                  <Crown className="w-3 h-3" />
                  {user.vipTier.toUpperCase()}
                </span>
              )}
              {user.role !== 'user' && (
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#E9D5FF]">
                  · {ROLE_LABELS[user.role]}
                </span>
              )}
            </div>
            <div className="text-xs text-[#D6CEE8] break-all">
              @{user.username} · {user.email}
            </div>
            <div className="flex flex-wrap items-center gap-4 mt-2 text-xs font-mono-num">
              <span className="text-[#F3CF65] inline-flex items-center gap-1">
                <Coins className="w-3.5 h-3.5" /> {user.coins.toLocaleString()} own coins
              </span>
              <span className="text-emerald-300 inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> {(user.exchangeCoins ?? 0).toLocaleString()} exchange
              </span>
              <span className="text-[#E9D5FF] inline-flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5" /> {user.wins} wins
              </span>
              <span className="text-[#FDE68A] inline-flex items-center gap-1">
                <Gift className="w-3.5 h-3.5" /> {user.giftsReceivedValue.toLocaleString()} gifted
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPersonalPage(true)}
            className="min-h-[44px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-1.5"
          >
            <Eye className="w-4 h-4" />
            Personal Page
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[44px] px-4 rounded-xl bg-black/40 hover:bg-rose-950/70 border border-white/15 hover:border-rose-500/40 text-xs font-semibold text-[#E6DFF5] inline-flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Wallet Mode: Coins, Exchange & Daily Treasury only */}
      {mode === 'wallet' && (
        <>
          <PayPalCoinStore
            user={user}
            onUserUpdated={onUserUpdated}
            onNotify={onNotify}
          />

          <DualCoinWalletSection
            user={user}
            exchangeSettings={exchangeSettings}
            exchangeHistory={exchangeHistory}
            onExchangeCompleted={(payload) => {
              onUserUpdated(payload.user);
              setExchangeSettings(payload.exchangeSettings);
              setExchangeHistory(payload.exchangeHistory);
              void loadWallet();
            }}
            onSettingsUpdated={(cfg) => setExchangeSettings(cfg)}
            onNotify={onNotify}
          />
        </>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Profile Mode: ONLY Royal Profile */}
        {mode === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-12 max-w-2xl p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-white">Royal Profile</h2>

          <div>
            <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Display Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={32}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Bio</label>
            <textarea
              rows={3}
              maxLength={180}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full p-3.5 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label className="block text-xs font-medium text-[#B6ACC8]">Profile Photo Gallery</label>
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => avatarFileRef.current?.click()}
                className="min-h-[36px] px-3 rounded-lg bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                {uploadingAvatar ? 'Uploading...' : 'Choose Photo from Gallery'}
              </button>
              <input
                ref={avatarFileRef}
                type="file"
                accept="image/*"
                aria-label="Choose profile photo from gallery"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  if (file.size > 8 * 1024 * 1024) {
                    onNotify('Photo must be 8 MB or smaller.');
                    return;
                  }
                  setUploadingAvatar(true);
                  try {
                    const res = await uploadProfileAvatar(file);
                    setAvatarUrl(res.avatarUrl);
                    onUserUpdated(res.user);
                    onNotify('Profile photo updated from your gallery!');
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Unable to upload profile photo.');
                  } finally {
                    setUploadingAvatar(false);
                  }
                }}
              />
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
              {(avatarUrl.startsWith('data:image/') ||
                avatarUrl.startsWith('/api/')) && (
                <button
                  type="button"
                  onClick={() => setAvatarUrl(avatarUrl)}
                  className="p-1 rounded-xl border border-[#D4AF37] bg-[#D4AF37]/15 relative"
                  title="Your Gallery Photo"
                >
                  <img
                    src={avatarUrl || AVATAR_OPTIONS[0].url}
                    alt="My Gallery Photo"
                    referrerPolicy="no-referrer"
                    className="w-full aspect-square rounded-lg object-cover"
                  />
                  <span className="absolute bottom-1.5 left-1.5 right-1.5 px-1 py-0.5 rounded bg-black/75 text-[9px] font-bold text-[#F3CF65] text-center truncate">
                    Gallery
                  </span>
                </button>
              )}
              {AVATAR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAvatarUrl(opt.url)}
                  className={`p-1 rounded-xl border ${
                    avatarUrl === opt.url ? 'border-[#D4AF37] bg-[#D4AF37]/15' : 'border-white/10 opacity-75 hover:opacity-100'
                  }`}
                >
                  <img
                    src={opt.url}
                    alt={opt.label}
                    referrerPolicy="no-referrer"
                    className="w-full aspect-square rounded-lg object-cover"
                  />
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
        )}

        {/* Wallet Mode: Royal Treasury */}
        {mode === 'wallet' && (
        <div className="lg:col-span-12 p-5 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/20 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#F3CF65]">Royal Treasury</h2>
              <p className="text-xs text-[#A89EC0]">Earn coins from daily tributes, game wins, and gifts.</p>
            </div>
            <button
              type="button"
              disabled={!canClaimDaily || !dailyRewardEnabled || claiming}
              onClick={handleClaimDaily}
              className="min-h-[44px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              {!dailyRewardEnabled
                ? 'Paused'
                : canClaimDaily
                  ? `Claim +${dailyRewardAmount.toLocaleString()}`
                  : 'Claimed Today'}
            </button>
          </div>

          <div className="divide-y divide-white/5 max-h-72 overflow-y-auto">
            {history.length === 0 ? (
              <p className="text-xs text-[#8E83A8] py-6 text-center">No coin transactions yet.</p>
            ) : (
              history.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="text-white truncate">{item.reason}</div>
                    <div className="text-[11px] text-[#685F80] font-mono-num">
                      {new Date(item.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <span
                    className={`font-mono-num font-bold whitespace-nowrap ${
                      item.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {item.amount >= 0 ? `+${item.amount.toLocaleString()}` : item.amount.toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
        )}
      </div>

      <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#8E83A8] border-t border-white/5">
        <span>All Royal Coins &amp; game stakes are virtual entertainment items only.</span>
        <div className="flex items-center gap-4">
          <a
            href="/privacy-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#C4B5FD] hover:text-[#F3CF65] underline underline-offset-4"
          >
            Privacy Policy
          </a>
          <button
            type="button"
            onClick={() => {
              setDeletePassword('');
              setShowDeleteModal(true);
            }}
            className="text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 underline underline-offset-4"
          >
            <Trash2 className="w-3 h-3" />
            Delete Account
          </button>
        </div>
      </div>

      {showPersonalPage && (
        <PersonalPageModal
          member={user}
          isSelf
          onClose={() => setShowPersonalPage(false)}
        />
      )}

      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#130F1F] border border-rose-500/40 p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-rose-300">Delete Royal Account</h3>
            <p className="text-xs text-[#D6CEE8] leading-relaxed">
              This deletes your profile, wallet, and private account data. Previously delivered chat messages may remain visible to other members. Enter your password to confirm.
            </p>
            <form onSubmit={handleDeleteAccount} className="space-y-3">
              <input
                type="password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Enter current password"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-sm text-white focus:outline-none focus:border-rose-400"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(false)}
                  className="min-h-[42px] px-4 rounded-xl bg-white/5 text-xs font-semibold text-[#B6ACC8] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deletingAccount}
                  className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
                >
                  {deletingAccount ? 'Deleting...' : 'Delete Permanently'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
