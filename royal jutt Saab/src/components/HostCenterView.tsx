import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Award,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Edit3,
  Gift,
  Landmark,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  addHostTeamMemberApi,
  claimHostRewardApi,
  deleteHostBankAccountApi,
  exchangeHostDiamondsApi,
  fetchHostCenterApi,
  removeHostTeamMemberApi,
  requestHostWithdrawalApi,
  saveHostBankAccountApi,
  updateHostCenterProfileApi,
} from '../services/api';
import { calculateFixedHalfExchange } from '../shared/types';
import type {
  BankMethodType,
  DiamondTxType,
  HostBankAccountRecord,
  HostCenterDashboardResponse,
  HostIncomePeriod,
  HostStatus,
  UserProfile,
} from '../shared/types';
import { AvatarWithFrame } from './AvatarWithFrame';
import { DEFAULT_USER_DECORATIONS } from '../shared/decorations';

interface HostCenterViewProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onOpenCreateRoom: () => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

type HostSectionTab = 'overview' | 'diamonds' | 'team' | 'rewards' | 'bank';

const GoldDiamondIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="rj-gold-dia-top" x1="4" y1="5" x2="32" y2="30" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFF3B0" />
        <stop offset="45%" stopColor="#F3CF65" />
        <stop offset="100%" stopColor="#B8860B" />
      </linearGradient>
      <linearGradient id="rj-gold-dia-facet" x1="18" y1="12" x2="18" y2="32" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FCD34D" />
        <stop offset="100%" stopColor="#92400E" />
      </linearGradient>
    </defs>
    <path d="M9.5 6H26.5L32.5 13.5L18 31L3.5 13.5L9.5 6Z" fill="url(#rj-gold-dia-top)" />
    <path d="M3.5 13.5H32.5L18 31L3.5 13.5Z" fill="url(#rj-gold-dia-facet)" opacity="0.88" />
    <path d="M12.5 6L10.5 13.5L18 31L25.5 13.5L23.5 6" stroke="#FFFBEB" strokeOpacity="0.65" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M3.5 13.5H32.5" stroke="#FFFBEB" strokeOpacity="0.7" strokeWidth="1.1" />
  </svg>
);

const HOST_STATUS_META: Record<HostStatus, { label: string; badgeClass: string }> = {
  agency_owner: {
    label: 'Agency Owner',
    badgeClass: 'bg-gradient-to-r from-[#F3CF65]/25 to-[#D4AF37]/20 border-[#F3CF65]/60 text-[#FEF08A]',
  },
  agent: {
    label: 'Verified Agent',
    badgeClass: 'bg-[#A855F7]/25 border-[#C084FC]/60 text-[#F3E8FF]',
  },
  host: {
    label: 'Official Host',
    badgeClass: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
  },
  member: {
    label: 'Host Member',
    badgeClass: 'bg-white/10 border-white/20 text-[#D8CCF0]',
  },
};

const BANK_METHOD_OPTIONS: Array<{ id: BankMethodType; label: string }> = [
  { id: 'bank', label: 'Bank Account' },
  { id: 'jazzcash', label: 'JazzCash' },
  { id: 'easypaisa', label: 'Easypaisa' },
  { id: 'wise', label: 'Wise / Wire' },
  { id: 'usdt', label: 'USDT (TRC20)' },
];

function formatTxLabel(txType: DiamondTxType): string {
  switch (txType) {
    case 'gift_received':
      return 'Gift Received';
    case 'host_commission':
      return 'Host Bonus';
    case 'agent_commission':
      return 'Agent Commission';
    case 'reward_daily':
      return 'Daily Reward';
    case 'reward_weekly':
      return 'Weekly Reward';
    case 'withdrawal_hold':
      return 'Exchange Hold (Legacy)';
    case 'withdrawal_refund':
      return 'Exchange Refund (Legacy)';
    case 'exchange_converted':
      return 'Diamond Exchange (50%)';
    case 'admin_adjust':
      return 'Admin Adjust';
    default:
      return 'Transaction';
  }
}

function makeIdempotencyKey(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export const HostCenterView: React.FC<HostCenterViewProps> = ({
  user,
  onUserUpdated,
  onOpenCreateRoom,
  onBack,
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState<HostCenterDashboardResponse | null>(null);
  const [activeTab, setActiveTab] = useState<HostSectionTab>('overview');
  const [incomePeriod, setIncomePeriod] = useState<HostIncomePeriod>('today');

  // Agency name editor
  const [editingAgency, setEditingAgency] = useState(false);
  const [agencyDraft, setAgencyDraft] = useState('');
  const [savingAgency, setSavingAgency] = useState(false);

  // Team member management
  const [memberInput, setMemberInput] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // Bank Account form
  const [showBankForm, setShowBankForm] = useState(false);
  const [editingBankId, setEditingBankId] = useState<string | null>(null);
  const [bankMethod, setBankMethod] = useState<BankMethodType>('bank');
  const [bankName, setBankName] = useState('');
  const [accountTitle, setAccountTitle] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ibanOrRouting, setIbanOrRouting] = useState('');
  const [country, setCountry] = useState('Pakistan');
  const [isDefaultBank, setIsDefaultBank] = useState(true);
  const [savingBank, setSavingBank] = useState(false);

  // Withdrawal form
  const [withdrawBankId, setWithdrawBankId] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);

  // Reward claiming
  const [claimingTaskId, setClaimingTaskId] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await fetchHostCenterApi();
        setData(res);
        setAgencyDraft(res.profile.agencyName || '');
        if (res.bankAccounts.length > 0) {
          setWithdrawBankId((prev) => {
            if (prev && res.bankAccounts.some((b) => b.id === prev)) return prev;
            return res.bankAccounts.find((b) => b.isDefault)?.id || res.bankAccounts[0].id;
          });
        }
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Unable to load Host Center');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  const dec = useMemo(() => ({ ...DEFAULT_USER_DECORATIONS, ...(user.decorations || {}) }), [user.decorations]);

  const profile = data?.profile;
  const settings = data?.settings;
  const activeIncome = data?.incomeByPeriod?.[incomePeriod] ?? {
    period: incomePeriod,
    totalIncome: 0,
    hostIncome: 0,
    agentIncome: 0,
    rewardIncome: 0,
    giftsCount: 0,
  };

  const statusMeta = HOST_STATUS_META[profile?.hostStatus || user.hostStatus || 'member'];
  const canManageTeam =
    user.role === 'super_admin' ||
    user.role === 'admin' ||
    user.role === 'manager' ||
    user.role === 'agency' ||
    user.isOwner ||
    profile?.hostStatus === 'agent' ||
    profile?.hostStatus === 'agency_owner';

  const copyHostId = async () => {
    const idVal = profile?.hostId || user.hostId || user.username;
    try {
      await navigator.clipboard.writeText(idVal);
      onNotify(`Copied Host ID: ${idVal}`);
    } catch {
      onNotify(`Host ID: ${idVal}`);
    }
  };

  const handleSaveAgencyName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAgency(true);
    try {
      const res = await updateHostCenterProfileApi({ agencyName: agencyDraft.trim() });
      onUserUpdated(res.user);
      setData(res.dashboard);
      setEditingAgency(false);
      onNotify('Agency name updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save agency name');
    } finally {
      setSavingAgency(false);
    }
  };

  const handleAddTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberInput.trim()) return;
    setAddingMember(true);
    try {
      const res = await addHostTeamMemberApi(memberInput.trim());
      setData(res.dashboard);
      setMemberInput('');
      onNotify(`${res.member.displayName} added to your team.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to add team member');
    } finally {
      setAddingMember(false);
    }
  };

  const handleRemoveTeamMember = async (memberId: string, name: string) => {
    setRemovingId(memberId);
    try {
      const res = await removeHostTeamMemberApi(memberId);
      setData(res.dashboard);
      onNotify(`Removed ${name} from team.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to remove team member');
    } finally {
      setRemovingId(null);
    }
  };

  const openBankEditor = (acct?: HostBankAccountRecord) => {
    if (acct) {
      setEditingBankId(acct.id);
      setBankMethod(acct.methodType);
      setBankName(acct.bankName);
      setAccountTitle(acct.accountTitle);
      setAccountNumber(acct.accountNumber);
      setIbanOrRouting(acct.ibanOrRouting);
      setCountry(acct.country);
      setIsDefaultBank(acct.isDefault);
    } else {
      setEditingBankId(null);
      setBankMethod('bank');
      setBankName('');
      setAccountTitle(user.displayName);
      setAccountNumber('');
      setIbanOrRouting('');
      setCountry('Pakistan');
      setIsDefaultBank((data?.bankAccounts.length || 0) === 0);
    }
    setShowBankForm(true);
  };

  const handleSaveBankAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBank(true);
    try {
      const res = await saveHostBankAccountApi({
        id: editingBankId || undefined,
        bankName: bankName.trim(),
        accountTitle: accountTitle.trim(),
        accountNumber: accountNumber.trim(),
        ibanOrRouting: ibanOrRouting.trim(),
        country: country.trim() || 'Pakistan',
        methodType: bankMethod,
        isDefault: isDefaultBank,
      });
      setData(res.dashboard);
      setWithdrawBankId(res.account.id);
      setShowBankForm(false);
      setEditingBankId(null);
      onNotify(editingBankId ? 'Bank account updated.' : 'Bank account added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save bank account');
    } finally {
      setSavingBank(false);
    }
  };

  const handleDeleteBank = async (accountId: string) => {
    try {
      const res = await deleteHostBankAccountApi(accountId);
      setData(res.dashboard);
      onNotify('Bank account removed.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete bank account');
    }
  };

  const handleDiamondExchange = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Math.floor(Number(withdrawAmount));
    if (!Number.isSafeInteger(numeric) || numeric < 2) {
      onNotify('Enter at least 2 diamonds to exchange at the 50% rate.');
      return;
    }
    setSubmittingWithdraw(true);
    try {
      const res = await exchangeHostDiamondsApi({
        diamondsAmount: numeric,
        idempotencyKey: makeIdempotencyKey('hdx'),
      });
      onUserUpdated(res.user);
      setData(res.dashboard);
      setWithdrawAmount('');
      onNotify(
        res.duplicate
          ? 'This exchange was already completed safely.'
          : `Exchanged ${res.record.diamondsSpent.toLocaleString()} diamonds → +${res.record.coinsReceived.toLocaleString()} Royal Coins (50%)!`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to exchange diamonds');
    } finally {
      setSubmittingWithdraw(false);
    }
  };

  const handleClaimReward = async (taskId: string) => {
    setClaimingTaskId(taskId);
    try {
      const res = await claimHostRewardApi(taskId);
      onUserUpdated(res.user);
      setData(res.dashboard);
      onNotify(`Claimed +${res.awardedDiamonds.toLocaleString()} Diamonds!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to claim reward');
    } finally {
      setClaimingTaskId(null);
    }
  };

  const estimatedUsd = useMemo(() => {
    const raw = Math.floor(Number(withdrawAmount) || 0);
    const rate = settings?.diamondsPerUsd || 10_000;
    return (raw / Math.max(1, rate)).toFixed(2);
  }, [withdrawAmount, settings?.diamondsPerUsd]);

  const totalDiamondsUsd = useMemo(() => {
    const bal = profile?.diamonds ?? user.diamonds ?? 0;
    const rate = settings?.diamondsPerUsd || 10_000;
    return (bal / Math.max(1, rate)).toFixed(2);
  }, [profile?.diamonds, user.diamonds, settings?.diamondsPerUsd]);

  return (
    <div className="min-h-[calc(100dvh-4rem)] pb-24 md:pb-12 bg-gradient-to-b from-[#4C1291] via-[#22094B] to-[#0B0417] text-white">
      <div className="max-w-4xl mx-auto px-4 pt-4 space-y-4">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Me"
              className="min-h-[44px] min-w-[44px] rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-[#F3CF65] shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-white tracking-wide truncate">
                Host Center
              </h1>
              <p className="text-[11px] text-[#E5D4FF]/80 truncate">
                Official Royal Jutt Diamonds, Team &amp; Payout Hub
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadDashboard(true)}
              disabled={refreshing}
              aria-label="Refresh Host Center"
              className="min-h-[44px] min-w-[44px] rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-[#E9D5FF]"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onOpenCreateRoom}
              className="min-h-[44px] px-3.5 rounded-2xl bg-gradient-to-r from-[#F3CF65] to-[#D4AF37] text-[#140A24] font-bold text-xs inline-flex items-center gap-1.5 shadow-lg"
            >
              <Radio className="w-4 h-4" />
              <span>Go Live</span>
            </button>
          </div>
        </div>

        {/* 1. Host Profile Premium Card */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#3B1072]/95 via-[#25094D]/95 to-[#160530]/95 border border-[#C084FC]/30 p-4 sm:p-5 shadow-2xl">
          <div className="absolute -right-8 -top-8 w-40 h-40 rounded-full bg-[#D4AF37]/15 blur-2xl pointer-events-none" />
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <AvatarWithFrame
                avatarUrl={profile?.avatarUrl || user.avatarUrl}
                displayName={profile?.displayName || user.displayName}
                frameId={dec.frame}
                frameMeta={user.activeFrameMeta}
                micWaveId={dec.micWave}
                size="lg"
              />
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                    {profile?.displayName || user.displayName}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-lg border text-[10px] font-bold uppercase tracking-wider ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-[#DFD1FA]">
                  <span>@{profile?.username || user.username}</span>
                  <span className="text-white/30">•</span>
                  <button
                    type="button"
                    onClick={copyHostId}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#F3CF65] font-mono-num font-bold"
                  >
                    <span>Host ID: {profile?.hostId || user.hostId || 'Assigning...'}</span>
                    <Copy className="w-3 h-3" />
                  </button>
                </div>

                {/* Editable Agency Name */}
                {editingAgency ? (
                  <form onSubmit={handleSaveAgencyName} className="flex items-center gap-2 pt-0.5">
                    <input
                      type="text"
                      maxLength={48}
                      value={agencyDraft}
                      onChange={(e) => setAgencyDraft(e.target.value)}
                      placeholder="Enter Agency Name..."
                      className="min-h-[38px] px-3 rounded-xl bg-[#100523]/90 border border-[#F3CF65]/50 text-xs text-white focus:outline-none focus:border-[#F3CF65]"
                    />
                    <button
                      type="submit"
                      disabled={savingAgency}
                      className="min-h-[38px] px-3 rounded-xl bg-[#D4AF37] text-[#140A24] text-xs font-bold inline-flex items-center gap-1"
                    >
                      {savingAgency ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAgency(false);
                        setAgencyDraft(profile?.agencyName || '');
                      }}
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-white/10 text-white flex items-center justify-center"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#D8CCF0]">
                      <Building2 className="w-3.5 h-3.5 text-[#F3CF65]" />
                      Agency:{' '}
                      <strong className="text-white">{profile?.agencyName || 'Independent Host'}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAgencyDraft(profile?.agencyName || '');
                        setEditingAgency(true);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-[#F3CF65]"
                    >
                      <Edit3 className="w-3 h-3" />
                      Edit
                    </button>
                    {profile?.supervisingAgentName && (
                      <span className="text-[11px] text-[#C4B5FD]">
                        Agent: {profile.supervisingAgentName}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/10">
              <div className="text-left sm:text-right">
                <div className="text-[10px] uppercase tracking-wider text-[#D8CCF0]">Commission Share</div>
                <div className="text-sm font-bold text-[#F3CF65] font-mono-num">
                  {settings?.hostDiamondSharePct ?? 50}% Host · {profile?.commissionRate ?? settings?.agentCommissionPct ?? 10}% Agent
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#120526]/80 border border-white/10 text-[11px] text-[#E9D5FF]">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Verified Ledger</span>
              </div>
            </div>
          </div>
        </section>

        {/* 2. My Diamonds Hero Card */}
        <section className="rounded-3xl bg-gradient-to-r from-[#2E0F5F] via-[#3A1273] to-[#230A49] border border-[#F3CF65]/35 p-4 sm:p-5 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#F3CF65]/25 to-[#7C3AED]/30 border border-[#F3CF65]/50 flex items-center justify-center shrink-0 shadow-inner">
                <GoldDiamondIcon className="w-9 h-9" />
              </div>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#FDE68A]/85">
                  My Diamonds Balance
                </div>
                <div className="flex items-baseline gap-2.5 mt-0.5">
                  <span className="font-mono-num text-3xl sm:text-4xl font-extrabold text-[#F3CF65]">
                    {(profile?.diamonds ?? user.diamonds ?? 0).toLocaleString()}
                  </span>
                  <span className="text-xs font-semibold text-[#D8CCF0]">≈ ${totalDiamondsUsd} USD</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('diamonds')}
                className="min-h-[44px] px-3.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white"
              >
                History
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('bank')}
                className="min-h-[44px] px-4 rounded-2xl bg-gradient-to-r from-[#F3CF65] to-[#D4AF37] hover:brightness-105 text-[#140A24] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-lg"
              >
                <Wallet className="w-4 h-4" />
                Exchange Coins
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 mt-4 pt-3.5 border-t border-white/10">
            <div className="rounded-2xl bg-[#160631]/75 px-3 py-2.5 border border-white/10">
              <div className="text-[10px] text-[#C4B5FD] uppercase tracking-wide">Earned Total</div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-white mt-0.5">
                {(profile?.earnedDiamonds ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl bg-[#160631]/75 px-3 py-2.5 border border-white/10">
              <div className="text-[10px] text-[#C4B5FD] uppercase tracking-wide">Received Gifts</div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-[#F3CF65] mt-0.5">
                {(profile?.receivedDiamonds ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl bg-[#160631]/75 px-3 py-2.5 border border-white/10">
              <div className="text-[10px] text-[#C4B5FD] uppercase tracking-wide">Exchange Rate</div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-emerald-300 mt-0.5">
                50% Fixed
              </div>
            </div>
          </div>
        </section>

        {/* Feature Navigation Strip (Mobile Friendly Scrollable Bar) */}
        <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#140729]/90 border border-[#A855F7]/25 overflow-x-auto no-scrollbar">
          {[
            { id: 'overview', label: 'My Income', icon: TrendingUp },
            { id: 'diamonds', label: 'My Diamonds', icon: Sparkles },
            { id: 'team', label: 'Team Member', icon: Users },
            { id: 'rewards', label: 'Host Rewards', icon: Award },
            { id: 'bank', label: 'Exchange Coins', icon: Landmark },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as HostSectionTab)}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all ${
                  active
                    ? 'bg-gradient-to-r from-[#F3CF65] to-[#D4AF37] text-[#140A24] shadow-md'
                    : 'text-[#D8CCF0] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {loading && !data ? (
          <div className="rounded-3xl bg-[#190836]/90 border border-white/10 p-10 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 text-[#F3CF65] animate-spin" />
            <p className="text-xs text-[#D8CCF0]">Loading your live Host Center data...</p>
          </div>
        ) : (
          <>
            {/* SECTION A: MY INCOME */}
            {activeTab === 'overview' && (
              <section className="rounded-3xl bg-[#1B0938]/95 border border-[#A855F7]/25 p-4 sm:p-5 space-y-4 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base sm:text-lg font-bold text-white flex items-center gap-2">
                      <TrendingUp className="w-5 h-5 text-[#F3CF65]" />
                      My Income Breakdown
                    </h3>
                    <p className="text-xs text-[#C4B5FD]">
                      Live earnings calculated automatically from gift &amp; commission transactions.
                    </p>
                  </div>

                  {/* Period Filter Buttons */}
                  <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#110426] border border-white/10">
                    {(
                      [
                        { id: 'today', label: 'Today' },
                        { id: 'week', label: 'This Week' },
                        { id: 'month', label: 'This Month' },
                        { id: 'all', label: 'All Time' },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setIncomePeriod(p.id)}
                        className={`min-h-[38px] px-2.5 rounded-lg text-[11px] font-bold transition-colors ${
                          incomePeriod === p.id
                            ? 'bg-[#7C3AED] text-white shadow'
                            : 'text-[#B9A7DC] hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-gradient-to-br from-[#37126C] to-[#23094A] border border-[#F3CF65]/40 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#FDE68A]">Total Income</span>
                      <GoldDiamondIcon className="w-5 h-5" />
                    </div>
                    <div className="font-mono-num text-2xl font-extrabold text-[#F3CF65] mt-2">
                      {activeIncome.totalIncome.toLocaleString()}
                    </div>
                    <div className="text-[11px] text-[#D8CCF0] mt-1">
                      {activeIncome.giftsCount.toLocaleString()} gifts received in period
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#13062A] border border-[#A855F7]/25 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#E9D5FF]">Host Income</span>
                      <Gift className="w-4 h-4 text-[#F3CF65]" />
                    </div>
                    <div className="font-mono-num text-2xl font-extrabold text-white mt-2">
                      {activeIncome.hostIncome.toLocaleString()}
                    </div>
                    <div className="text-[11px] text-[#A89EC0] mt-1">
                      From voice room gifts ({settings?.hostDiamondSharePct ?? 50}% share)
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#13062A] border border-[#A855F7]/25 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#E9D5FF]">Agent Income</span>
                      <Users className="w-4 h-4 text-[#C084FC]" />
                    </div>
                    <div className="font-mono-num text-2xl font-extrabold text-white mt-2">
                      {activeIncome.agentIncome.toLocaleString()}
                    </div>
                    <div className="text-[11px] text-[#A89EC0] mt-1">
                      Team commission + {activeIncome.rewardIncome.toLocaleString()} rewards
                    </div>
                  </div>
                </div>

                {/* Quick Glance at Recent Tasks & Team */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('rewards')}
                    className="min-h-[60px] rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 p-3.5 flex items-center justify-between text-left transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#F3CF65]/20 flex items-center justify-center text-[#F3CF65]">
                        <Award className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">Daily &amp; Weekly Host Tasks</div>
                        <div className="text-[11px] text-[#C4B5FD]">
                          {(data?.rewardTasks || []).filter((t) => t.claimable).length} ready to claim
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-[#F3CF65]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('team')}
                    className="min-h-[60px] rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 p-3.5 flex items-center justify-between text-left transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#A855F7]/25 flex items-center justify-center text-[#E9D5FF]">
                        <Users className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">Agency Team Members</div>
                        <div className="text-[11px] text-[#C4B5FD]">
                          {(data?.teamMembers || []).length} active hosts in your team
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-[#E9D5FF]" />
                  </button>
                </div>
              </section>
            )}

            {/* SECTION B: MY DIAMONDS & LEDGER */}
            {activeTab === 'diamonds' && (
              <section className="rounded-3xl bg-[#1B0938]/95 border border-[#A855F7]/25 p-4 sm:p-5 space-y-4 shadow-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-base sm:text-lg font-bold text-white flex items-center gap-2">
                      <GoldDiamondIcon className="w-5 h-5" />
                      Diamond Transaction History
                    </h3>
                    <p className="text-xs text-[#C4B5FD]">
                      Complete record of earned, received, rewarded, and withdrawn diamonds.
                    </p>
                  </div>
                  <span className="text-xs font-mono-num text-[#F3CF65] font-bold">
                    {(data?.diamondHistory || []).length} records
                  </span>
                </div>

                {(data?.diamondHistory || []).length === 0 ? (
                  <div className="rounded-2xl bg-[#120526] border border-white/10 p-8 text-center space-y-2">
                    <GoldDiamondIcon className="w-10 h-10 mx-auto opacity-80" />
                    <p className="text-sm font-semibold text-white">No diamond transactions yet</p>
                    <p className="text-xs text-[#B9A7DC]">
                      Go live in a voice room to receive gifts or complete daily host tasks to earn diamonds.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {data!.diamondHistory.map((tx) => {
                      const positive = tx.amount >= 0;
                      return (
                        <div
                          key={tx.id}
                          className="rounded-2xl bg-[#13062A] border border-white/10 px-3.5 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                positive
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                                  : 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
                              }`}
                            >
                              {positive ? (
                                <ArrowDownLeft className="w-4 h-4" />
                              ) : (
                                <ArrowUpRight className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-white truncate">{tx.description}</span>
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-[#A89EC0] mt-0.5">
                                <span className="px-1.5 py-0.5 rounded bg-white/10 text-[#E9D5FF] text-[10px] font-semibold">
                                  {formatTxLabel(tx.txType)}
                                </span>
                                <span>{new Date(tx.createdAt).toLocaleString()}</span>
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div
                              className={`font-mono-num text-sm font-extrabold flex items-center gap-1 justify-end ${
                                positive ? 'text-[#F3CF65]' : 'text-rose-300'
                              }`}
                            >
                              <span>
                                {positive ? `+${tx.amount.toLocaleString()}` : tx.amount.toLocaleString()}
                              </span>
                              <GoldDiamondIcon className="w-4 h-4" />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* SECTION C: TEAM MEMBER */}
            {activeTab === 'team' && (
              <section className="rounded-3xl bg-[#1B0938]/95 border border-[#A855F7]/25 p-4 sm:p-5 space-y-4 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base sm:text-lg font-bold text-white flex items-center gap-2">
                      <Users className="w-5 h-5 text-[#F3CF65]" />
                      Team Member Roster
                    </h3>
                    <p className="text-xs text-[#C4B5FD]">
                      Track team hosts, Host IDs, and real-time diamond income performance.
                    </p>
                  </div>
                  <div className="text-xs font-mono-num text-[#F3CF65] font-bold">
                    {(data?.teamMembers || []).length} Members ·{' '}
                    {(data?.teamMembers || []).reduce((acc, m) => acc + m.allTimeIncome, 0).toLocaleString()} Diamonds
                  </div>
                </div>

                {/* Add Team Member Bar */}
                {canManageTeam ? (
                  <form onSubmit={handleAddTeamMember} className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <UserPlus className="w-4 h-4 text-[#A89EC0] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={memberInput}
                        onChange={(e) => setMemberInput(e.target.value)}
                        placeholder="Add host by @username or Host ID (e.g. HJ-123456)..."
                        className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#110426] border border-[#A855F7]/30 text-sm text-white placeholder-[#7C6F9B] focus:outline-none focus:border-[#F3CF65]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={addingMember || !memberInput.trim()}
                      className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#F3CF65] to-[#D4AF37] disabled:opacity-50 text-[#140A24] font-bold text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      {addingMember ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                      Add Member
                    </button>
                  </form>
                ) : (
                  <div className="rounded-2xl bg-[#13062A] border border-[#A855F7]/25 p-3.5 text-xs text-[#D8CCF0]">
                    Team recruitment is enabled for verified <strong className="text-[#F3CF65]">Agents &amp; Agency Owners</strong>. Ask an Admin to upgrade your status to start building your team.
                  </div>
                )}

                {(data?.teamMembers || []).length === 0 ? (
                  <div className="rounded-2xl bg-[#120526] border border-white/10 p-8 text-center space-y-2">
                    <Users className="w-10 h-10 mx-auto text-[#C084FC]/70" />
                    <p className="text-sm font-semibold text-white">No team members yet</p>
                    <p className="text-xs text-[#B9A7DC]">
                      {canManageTeam
                        ? 'Enter a member username or Host ID above to add them to your agency team.'
                        : 'Once assigned as an Agent, your recruited hosts and their earnings will appear here.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {data!.teamMembers.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-2xl bg-[#13062A] border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={m.avatarUrl}
                            alt={m.displayName}
                            className="w-11 h-11 rounded-full object-cover border border-[#F3CF65]/50 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-white truncate">{m.displayName}</span>
                              <span className="px-2 py-0.5 rounded bg-[#7C3AED]/30 text-[10px] font-bold text-[#E9D5FF] uppercase">
                                {HOST_STATUS_META[m.hostStatus]?.label || m.hostStatus}
                              </span>
                            </div>
                            <div className="text-xs text-[#B9A7DC] flex flex-wrap items-center gap-2 mt-0.5">
                              <span>@{m.username}</span>
                              <span>•</span>
                              <span className="font-mono-num text-[#F3CF65]">
                                {m.hostId || 'No Host ID'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4">
                          <div className="grid grid-cols-3 gap-3 text-right">
                            <div>
                              <div className="text-[10px] text-[#A89EC0]">Today</div>
                              <div className="font-mono-num text-xs font-bold text-emerald-300">
                                {m.todayIncome.toLocaleString()}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-[#A89EC0]">Month</div>
                              <div className="font-mono-num text-xs font-bold text-white">
                                {m.monthIncome.toLocaleString()}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-[#A89EC0]">All Time</div>
                              <div className="font-mono-num text-xs font-bold text-[#F3CF65]">
                                {m.allTimeIncome.toLocaleString()}
                              </div>
                            </div>
                          </div>

                          {canManageTeam && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveTeamMember(m.id, m.displayName)}
                              disabled={removingId === m.id}
                              aria-label={`Remove ${m.displayName}`}
                              className="min-h-[38px] min-w-[38px] rounded-xl bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 flex items-center justify-center shrink-0"
                            >
                              {removingId === m.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* SECTION D: HOST REWARDS */}
            {activeTab === 'rewards' && (
              <section className="rounded-3xl bg-[#1B0938]/95 border border-[#A855F7]/25 p-4 sm:p-5 space-y-5 shadow-xl">
                <div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-white flex items-center gap-2">
                    <Award className="w-5 h-5 text-[#F3CF65]" />
                    Daily &amp; Weekly Host Rewards
                  </h3>
                  <p className="text-xs text-[#C4B5FD]">
                    Earn diamond milestones from real room gifts and claim bonus diamonds.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(data?.rewardTasks || []).map((task) => {
                    const pct = Math.min(
                      100,
                      Math.round((task.currentProgress / Math.max(1, task.targetDiamonds)) * 100)
                    );
                    return (
                      <div
                        key={task.id}
                        className="rounded-2xl bg-[#13062A] border border-[#A855F7]/25 p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase ${
                                task.period === 'daily'
                                  ? 'bg-[#7C3AED]/30 text-[#E9D5FF]'
                                  : 'bg-[#D4AF37]/20 text-[#F3CF65]'
                              }`}
                            >
                              {task.period === 'daily' ? 'Daily Task' : 'Weekly Task'}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-mono-num font-extrabold text-[#F3CF65]">
                              +{task.rewardDiamonds.toLocaleString()}
                              <GoldDiamondIcon className="w-4 h-4" />
                            </span>
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-white">{task.title}</h4>
                            <p className="text-xs text-[#B9A7DC] mt-0.5">{task.description}</p>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-mono-num">
                            <span className="text-[#D8CCF0]">
                              {task.currentProgress.toLocaleString()} / {task.targetDiamonds.toLocaleString()}
                            </span>
                            <span className="text-[#F3CF65] font-bold">{pct}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#A855F7] to-[#F3CF65] transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>

                          <button
                            type="button"
                            disabled={!task.claimable || claimingTaskId === task.id}
                            onClick={() => void handleClaimReward(task.id)}
                            className={`w-full min-h-[42px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
                              task.claimed
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 cursor-default'
                                : task.claimable
                                  ? 'bg-gradient-to-r from-[#F3CF65] to-[#D4AF37] text-[#140A24] shadow-lg'
                                  : 'bg-white/10 text-[#9C92B6] cursor-not-allowed'
                            }`}
                          >
                            {claimingTaskId === task.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : task.claimed ? (
                              <>
                                <CheckCircle2 className="w-4 h-4" />
                                Claimed ({task.periodKey})
                              </>
                            ) : task.claimable ? (
                              <>
                                <Sparkles className="w-4 h-4" />
                                Claim +{task.rewardDiamonds.toLocaleString()} Diamonds
                              </>
                            ) : (
                              'In Progress'
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Reward Claim History */}
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#D8CCF0]">
                    Reward History
                  </h4>
                  {(data?.rewardHistory || []).length === 0 ? (
                    <p className="text-xs text-[#9C92B6]">No host rewards claimed yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {data!.rewardHistory.map((claim) => (
                        <div
                          key={claim.id}
                          className="rounded-xl bg-[#13062A] border border-white/10 px-3.5 py-2.5 flex items-center justify-between text-xs"
                        >
                          <div>
                            <span className="font-semibold text-white">{claim.taskId.replace(/_/g, ' ')}</span>
                            <span className="text-[#A89EC0] ml-2">({claim.periodKey})</span>
                            <div className="text-[10px] text-[#9C92B6]">
                              {new Date(claim.createdAt).toLocaleString()}
                            </div>
                          </div>
                          <span className="font-mono-num font-bold text-[#F3CF65]">
                            +{claim.diamondsAwarded.toLocaleString()} 💎
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* SECTION E: INSTANT 50% DIAMONDS → COINS EXCHANGE (Replaces Withdraw) */}
            {activeTab === 'bank' && (
              <div className="space-y-4">
                <section className="rounded-3xl bg-[#1B0938]/95 border border-[#F3CF65]/35 p-4 sm:p-5 space-y-4 shadow-xl">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base sm:text-lg font-bold text-white flex items-center gap-2">
                        <Wallet className="w-5 h-5 text-[#F3CF65]" />
                        Exchange Diamonds to Coins
                      </h3>
                      <p className="text-xs text-[#C4B5FD]">
                        Fixed 50% conversion rate · 1,000,000 💎 = 500,000 Royal Coins (instant &amp; secure).
                      </p>
                    </div>
                    <div className="text-xs font-mono-num font-bold text-[#F3CF65]">
                      Available: {(profile?.diamonds ?? 0).toLocaleString()} 💎
                    </div>
                  </div>

                  {/* Quick Presets */}
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {[100_000, 200_000, 500_000, 1_000_000, 2_000_000, 5_000_000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setWithdrawAmount(String(preset))}
                        className="min-h-[38px] px-2 rounded-xl bg-[#110426] hover:bg-[#230B4B] border border-white/15 text-[11px] font-mono-num font-bold text-[#F3CF65]"
                      >
                        {preset >= 1_000_000 ? `${preset / 1_000_000}M` : `${preset / 1_000}K`}
                      </button>
                    ))}
                  </div>

                  <form onSubmit={handleDiamondExchange} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <label className="block space-y-1 sm:col-span-2">
                      <span className="text-[11px] font-semibold text-[#D8CCF0]">
                        Diamonds to Exchange (You receive{' '}
                        <strong className="text-[#F3CF65] font-mono-num">
                          +{calculateFixedHalfExchange(Number(withdrawAmount) || 0).toLocaleString()}
                        </strong>{' '}
                        Royal Coins)
                      </span>
                      <div className="relative">
                        <input
                          type="number"
                          min={2}
                          step={2}
                          value={withdrawAmount}
                          onChange={(e) => setWithdrawAmount(e.target.value)}
                          placeholder="e.g. 1000000"
                          className="w-full min-h-[46px] pl-3.5 pr-16 rounded-xl bg-[#110426] border border-white/15 text-sm font-mono-num text-white focus:outline-none focus:border-[#F3CF65]"
                        />
                        <button
                          type="button"
                          onClick={() => setWithdrawAmount(String(profile?.diamonds ?? 0))}
                          className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] px-2.5 rounded-lg bg-[#D4AF37]/20 text-[#F3CF65] text-[11px] font-bold"
                        >
                          MAX
                        </button>
                      </div>
                    </label>

                    <button
                      type="submit"
                      disabled={submittingWithdraw || (profile?.diamonds ?? 0) < 2}
                      className="min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-[#F3CF65] to-[#D4AF37] disabled:opacity-50 text-[#140A24] text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                    >
                      {submittingWithdraw && <Loader2 className="w-4 h-4 animate-spin" />}
                      Exchange Coins (50%)
                    </button>
                  </form>

                  {/* Exchange Rate Reference */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px] font-mono-num">
                    {[
                      [100_000, 50_000],
                      [500_000, 250_000],
                      [1_000_000, 500_000],
                      [2_000_000, 1_000_000],
                    ].map(([from, to]) => (
                      <div key={from} className="rounded-xl bg-[#110426] border border-white/10 px-2.5 py-2 flex items-center justify-between">
                        <span className="text-[#C4B5FD]">{from.toLocaleString()}</span>
                        <span className="text-[#F3CF65] font-bold">→ {to.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>

                  {/* Diamond Exchange History */}
                  <div className="space-y-2 pt-3 border-t border-white/10">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#D8CCF0]">
                      Exchange History
                    </h4>
                    {(data?.diamondExchanges || []).length === 0 ? (
                      <p className="text-xs text-[#9C92B6]">No diamond exchanges completed yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {(data?.diamondExchanges || []).map((ex) => (
                          <div
                            key={ex.id}
                            className="rounded-2xl bg-[#13062A] border border-white/10 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="space-y-0.5">
                              <div className="text-xs font-bold text-white font-mono-num">
                                -{ex.diamondsSpent.toLocaleString()} 💎 → +{ex.coinsReceived.toLocaleString()} Coins (50%)
                              </div>
                              <div className="text-[11px] text-[#A89EC0]">
                                {new Date(ex.createdAt).toLocaleString()}
                              </div>
                            </div>
                            <div className="text-left sm:text-right font-mono-num">
                              <div className="text-xs font-extrabold text-[#F3CF65]">
                                +{ex.coinsReceived.toLocaleString()} Coins
                              </div>
                              <div className="text-[10px] text-[#C4B5FD]">
                                Bal: {ex.diamondsAfter.toLocaleString()} 💎
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
