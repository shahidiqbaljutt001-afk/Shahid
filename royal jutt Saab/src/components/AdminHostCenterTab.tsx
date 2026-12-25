import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Edit3,
  Gem,
  Landmark,
  Loader2,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  fetchAdminHostCenterApi,
  reviewAdminHostWithdrawalApi,
  updateAdminHostCenterSettingsApi,
  updateAdminHostRecordApi,
} from '../services/api';
import type {
  AdminHostCenterDashboardResponse,
  HostRewardTaskConfig,
  HostStatus,
} from '../shared/types';

interface AdminHostCenterTabProps {
  onNotify: (msg: string) => void;
}

type AdminHostSubSection = 'hosts' | 'withdrawals' | 'transactions' | 'settings';

export const AdminHostCenterTab: React.FC<AdminHostCenterTabProps> = ({ onNotify }) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AdminHostCenterDashboardResponse | null>(null);
  const [section, setSection] = useState<AdminHostSubSection>('hosts');
  const [search, setSearch] = useState('');

  // Settings drafts
  const [hostSharePct, setHostSharePct] = useState('50');
  const [agentCommPct, setAgentCommPct] = useState('10');
  const [minWithdraw, setMinWithdraw] = useState('10000');
  const [diamondsPerUsd, setDiamondsPerUsd] = useState('10000');
  const [dailyTasks, setDailyTasks] = useState<HostRewardTaskConfig[]>([]);
  const [weeklyTasks, setWeeklyTasks] = useState<HostRewardTaskConfig[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);

  // Host Editor modal state
  const [editingHostId, setEditingHostId] = useState<string | null>(null);
  const [editHostCode, setEditHostCode] = useState('');
  const [editHostStatus, setEditHostStatus] = useState<HostStatus>('host');
  const [editAgencyId, setEditAgencyId] = useState('');
  const [editAgencyName, setEditAgencyName] = useState('');
  const [editCommRate, setEditCommRate] = useState('10');
  const [editDiamondsDelta, setEditDiamondsDelta] = useState('');
  const [editAdjustReason, setEditAdjustReason] = useState('');
  const [savingHost, setSavingHost] = useState(false);

  // Withdrawal review note state
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminHostCenterApi();
      setData(res);
      setHostSharePct(String(res.settings.hostDiamondSharePct));
      setAgentCommPct(String(res.settings.agentCommissionPct));
      setMinWithdraw(String(res.settings.minWithdrawalDiamonds));
      setDiamondsPerUsd(String(res.settings.diamondsPerUsd));
      setDailyTasks(res.settings.dailyTasks);
      setWeeklyTasks(res.settings.weeklyTasks);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load Host Center admin data');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const agentsList = useMemo(
    () =>
      (data?.hosts || []).filter(
        (h) => h.hostStatus === 'agent' || h.hostStatus === 'agency_owner' || h.role === 'agency'
      ),
    [data?.hosts]
  );

  const filteredHosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = data?.hosts || [];
    if (!q) return rows;
    return rows.filter(
      (h) =>
        h.displayName.toLowerCase().includes(q) ||
        h.username.toLowerCase().includes(q) ||
        (h.hostId || '').toLowerCase().includes(q) ||
        (h.agencyName || '').toLowerCase().includes(q)
    );
  }, [data?.hosts, search]);

  const filteredTx = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = data?.transactions || [];
    if (!q) return rows;
    return rows.filter(
      (t) =>
        t.displayName.toLowerCase().includes(q) ||
        t.username.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.txType.toLowerCase().includes(q)
    );
  }, [data?.transactions, search]);

  const openHostEditor = (h: AdminHostCenterDashboardResponse['hosts'][number]) => {
    setEditingHostId(h.id);
    setEditHostCode(h.hostId || '');
    setEditHostStatus(h.hostStatus);
    setEditAgencyId(h.agencyId || '');
    setEditAgencyName(h.agencyName || '');
    setEditCommRate(String(h.commissionRate));
    setEditDiamondsDelta('');
    setEditAdjustReason('');
  };

  const handleSaveHostRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHostId) return;
    setSavingHost(true);
    try {
      const deltaNum = editDiamondsDelta.trim() ? Math.floor(Number(editDiamondsDelta)) : 0;
      const res = await updateAdminHostRecordApi(editingHostId, {
        hostId: editHostCode.trim() || null,
        hostStatus: editHostStatus,
        agencyId: editAgencyId || null,
        agencyName: editAgencyName.trim() || null,
        commissionRate: Number(editCommRate),
        diamondsDelta: Number.isFinite(deltaNum) ? deltaNum : 0,
        adjustReason: editAdjustReason.trim() || undefined,
      });
      setData(res.dashboard);
      setEditingHostId(null);
      onNotify(`Updated host settings for ${res.user.displayName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update host record');
    } finally {
      setSavingHost(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await updateAdminHostCenterSettingsApi({
        hostDiamondSharePct: Number(hostSharePct),
        agentCommissionPct: Number(agentCommPct),
        minWithdrawalDiamonds: Math.floor(Number(minWithdraw)),
        diamondsPerUsd: Math.floor(Number(diamondsPerUsd)),
        dailyTasks,
        weeklyTasks,
      });
      setData(res.dashboard);
      onNotify('Host Center commission & reward settings saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleReviewWithdrawal = async (id: string, action: 'approve' | 'reject') => {
    setReviewingId(id);
    try {
      const res = await reviewAdminHostWithdrawalApi(id, action, reviewNotes[id] || '');
      setData(res.dashboard);
      onNotify(
        action === 'approve'
          ? 'Withdrawal approved.'
          : 'Withdrawal rejected and diamonds refunded to host.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to review withdrawal');
    } finally {
      setReviewingId(null);
    }
  };

  const updateTaskField = (
    period: 'daily' | 'weekly',
    idx: number,
    patch: Partial<HostRewardTaskConfig>
  ) => {
    const updater = (prev: HostRewardTaskConfig[]) =>
      prev.map((t, i) => (i === idx ? { ...t, ...patch } : t));
    if (period === 'daily') setDailyTasks(updater);
    else setWeeklyTasks(updater);
  };

  if (loading && !data) {
    return (
      <div className="rounded-2xl bg-[#130F1F] border border-white/10 p-10 flex flex-col items-center gap-3">
        <Loader2 className="w-7 h-7 text-[#F3CF65] animate-spin" />
        <span className="text-xs text-[#A89EC0]">Loading Host Center Admin Dashboard...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Global KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[#130F1F] border border-[#D4AF37]/25 p-4">
          <div className="text-[11px] text-[#A89EC0] uppercase">Official Hosts</div>
          <div className="font-mono-num text-2xl font-bold text-white mt-1">
            {(data?.stats.totalHosts || 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-[#D4AF37] mt-0.5">
            {(data?.stats.totalAgents || 0).toLocaleString()} Agents / Agencies
          </div>
        </div>

        <div className="rounded-2xl bg-[#130F1F] border border-[#7C3AED]/30 p-4">
          <div className="text-[11px] text-[#A89EC0] uppercase">Diamonds in Circulation</div>
          <div className="font-mono-num text-2xl font-bold text-[#F3CF65] mt-1">
            {(data?.stats.totalDiamondsInCirculation || 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-[#A89EC0] mt-0.5">Live balance across hosts</div>
        </div>

        <div className="rounded-2xl bg-[#130F1F] border border-amber-500/30 p-4">
          <div className="text-[11px] text-[#A89EC0] uppercase">Legacy Exchange Queue</div>
          <div className="font-mono-num text-2xl font-bold text-amber-300 mt-1">
            {(data?.stats.pendingWithdrawalsCount || 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-amber-200/80 mt-0.5">
            {(data?.stats.pendingWithdrawalsDiamonds || 0).toLocaleString()} 💎 legacy records
          </div>
        </div>

        <div className="rounded-2xl bg-[#130F1F] border border-emerald-500/25 p-4">
          <div className="text-[11px] text-[#A89EC0] uppercase">Active Rates</div>
          <div className="font-mono-num text-lg font-bold text-emerald-300 mt-1">
            {data?.settings.hostDiamondSharePct ?? 50}% Host · {data?.settings.agentCommissionPct ?? 10}% Agent
          </div>
          <div className="text-[11px] text-[#A89EC0] mt-0.5">
            Exchange Rate: 50% Fixed (1M → 500K)
          </div>
        </div>
      </div>

      {/* Sub-navigation + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#130F1F] border border-white/10 overflow-x-auto">
          {[
            { id: 'hosts', label: 'Hosts & Agents', icon: Users },
            {
              id: 'withdrawals',
              label: `Exchange History (${data?.stats.pendingWithdrawalsCount || 0})`,
              icon: Landmark,
            },
            { id: 'transactions', label: 'Income & Ledger', icon: Gem },
            { id: 'settings', label: 'Commissions & Rewards', icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id as AdminHostSubSection)}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                  section === tab.id
                    ? 'bg-[#D4AF37] text-[#09080D]'
                    : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#F3CF65] inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* 1. HOSTS & AGENTS MANAGEMENT */}
      {section === 'hosts' && (
        <div className="rounded-2xl bg-[#130F1F] border border-white/10 p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white">Manage Hosts, Host IDs &amp; Agencies</h3>
              <p className="text-xs text-[#A89EC0]">
                Assign unique Host IDs, promote Agents, link Hosts to Agencies, and adjust diamonds.
              </p>
            </div>
            <div className="relative sm:w-64">
              <Search className="w-4 h-4 text-[#8E83A8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search host, ID or agency..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <div className="space-y-2">
            {filteredHosts.map((h) => (
              <div
                key={h.id}
                className="rounded-xl bg-[#0D0A16] border border-white/10 p-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={h.avatarUrl}
                    alt={h.displayName}
                    className="w-10 h-10 rounded-full object-cover border border-[#D4AF37]/40 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white truncate">{h.displayName}</span>
                      <span className="px-2 py-0.5 rounded bg-[#7C3AED]/25 text-[10px] font-bold text-[#E9D5FF] uppercase">
                        {h.hostStatus.replace('_', ' ')}
                      </span>
                      {h.hostId && (
                        <span className="px-2 py-0.5 rounded bg-[#D4AF37]/15 text-[10px] font-mono-num font-bold text-[#F3CF65]">
                          {h.hostId}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#9C92B6] flex flex-wrap items-center gap-2 mt-0.5">
                      <span>@{h.username}</span>
                      {h.agencyName && <span>• Agency: {h.agencyName}</span>}
                      <span>• Comm: {h.commissionRate}%</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-4">
                  <div className="grid grid-cols-3 gap-3 text-right">
                    <div>
                      <div className="text-[10px] text-[#8E83A8]">Balance</div>
                      <div className="font-mono-num text-xs font-bold text-[#F3CF65]">
                        {h.diamonds.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#8E83A8]">Host Inc.</div>
                      <div className="font-mono-num text-xs font-bold text-white">
                        {h.hostIncome.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#8E83A8]">Agent Inc.</div>
                      <div className="font-mono-num text-xs font-bold text-emerald-300">
                        {h.agentIncome.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openHostEditor(h)}
                    className="min-h-[38px] px-3 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center gap-1 shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Manage
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. WITHDRAWAL APPROVALS */}
      {section === 'withdrawals' && (
        <div className="rounded-2xl bg-[#130F1F] border border-white/10 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-white">Host Diamond Withdrawal Requests</h3>
            <p className="text-xs text-[#A89EC0]">
              Approve payouts or reject to automatically refund diamonds back to the host&apos;s balance.
            </p>
          </div>

          {(data?.withdrawals || []).length === 0 ? (
            <div className="rounded-xl bg-[#0D0A16] border border-white/10 p-8 text-center text-xs text-[#A89EC0]">
              No withdrawal requests yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {data!.withdrawals.map((w) => (
                <div
                  key={w.id}
                  className="rounded-xl bg-[#0D0A16] border border-white/10 p-3.5 space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white">
                          {w.displayName || 'Host'} (@{w.username || 'user'})
                        </span>
                        {w.hostId && (
                          <span className="text-[11px] font-mono-num text-[#F3CF65]">{w.hostId}</span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase inline-flex items-center gap-1 ${
                            w.status === 'approved'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : w.status === 'rejected'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {w.status === 'pending' && <Clock className="w-3 h-3" />}
                          {w.status}
                        </span>
                      </div>
                      <div className="text-xs text-[#C4B5FD] mt-1">
                        {w.bankSnapshot.bankName} ({w.bankSnapshot.methodType.toUpperCase()}) · Title:{' '}
                        <strong>{w.bankSnapshot.accountTitle}</strong> · No:{' '}
                        <span className="font-mono-num text-white">{w.bankSnapshot.accountNumber}</span>
                        {w.bankSnapshot.ibanOrRouting ? ` · IBAN: ${w.bankSnapshot.ibanOrRouting}` : ''}
                      </div>
                      <div className="text-[11px] text-[#8E83A8] mt-0.5">
                        Requested {new Date(w.createdAt).toLocaleString()}
                        {w.reviewedByName ? ` · Reviewed by ${w.reviewedByName}` : ''}
                        {w.adminNote ? ` · Note: ${w.adminNote}` : ''}
                      </div>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <div className="font-mono-num text-base font-extrabold text-[#F3CF65]">
                        {w.diamondsAmount.toLocaleString()} 💎
                      </div>
                      <div className="text-xs text-emerald-300 font-semibold">{w.payoutLabel}</div>
                    </div>
                  </div>

                  {w.status === 'pending' && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-white/10">
                      <input
                        type="text"
                        value={reviewNotes[w.id] || ''}
                        onChange={(e) => setReviewNotes((prev) => ({ ...prev, [w.id]: e.target.value }))}
                        placeholder="Optional payout reference / review note..."
                        className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#130F1F] border border-white/15 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={reviewingId === w.id}
                          onClick={() => void handleReviewWithdrawal(w.id, 'approve')}
                          className="min-h-[40px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#09080D] text-xs font-bold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === w.id}
                          onClick={() => void handleReviewWithdrawal(w.id, 'reject')}
                          className="min-h-[40px] px-4 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border border-rose-500/40 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <XCircle className="w-4 h-4" />
                          Reject &amp; Refund
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. ALL INCOME & DIAMOND TRANSACTIONS */}
      {section === 'transactions' && (
        <div className="rounded-2xl bg-[#130F1F] border border-white/10 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">All Host Income &amp; Diamond Transactions</h3>
              <p className="text-xs text-[#A89EC0]">
                Audit trail of gift diamonds, agent commissions, reward payouts, and withdrawals.
              </p>
            </div>
            <div className="relative sm:w-64">
              <Search className="w-4 h-4 text-[#8E83A8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter ledger..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
            {filteredTx.map((t) => (
              <div
                key={t.id}
                className="rounded-xl bg-[#0D0A16] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">{t.displayName}</span>
                    <span className="text-[#9C92B6]">@{t.username}</span>
                    <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] text-[#E9D5FF]">
                      {t.txType}
                    </span>
                  </div>
                  <div className="text-[#B6ACC8] truncate mt-0.5">{t.description}</div>
                  <div className="text-[10px] text-[#8E83A8]">{new Date(t.createdAt).toLocaleString()}</div>
                </div>
                <div
                  className={`font-mono-num text-sm font-bold shrink-0 ${
                    t.amount >= 0 ? 'text-[#F3CF65]' : 'text-rose-300'
                  }`}
                >
                  {t.amount >= 0 ? `+${t.amount.toLocaleString()}` : t.amount.toLocaleString()} 💎
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. COMMISSIONS & REWARD TASKS SETTINGS */}
      {section === 'settings' && (
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="rounded-2xl bg-[#130F1F] border border-white/10 p-4 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#F3CF65]" />
              Global Host Share, Agent Commission &amp; Cashout Rules
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[#B6ACC8]">Host Gift Diamond Share (%)</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={hostSharePct}
                  onChange={(e) => setHostSharePct(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-sm font-mono-num text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[#B6ACC8]">Default Agent Commission (%)</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={agentCommPct}
                  onChange={(e) => setAgentCommPct(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-sm font-mono-num text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[#B6ACC8]">Min Withdrawal (Diamonds)</span>
                <input
                  type="number"
                  min={100}
                  step={100}
                  value={minWithdraw}
                  onChange={(e) => setMinWithdraw(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-sm font-mono-num text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[#B6ACC8]">Diamonds per $1.00 USD</span>
                <input
                  type="number"
                  min={100}
                  step={100}
                  value={diamondsPerUsd}
                  onChange={(e) => setDiamondsPerUsd(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-sm font-mono-num text-white"
                />
              </label>
            </div>
          </div>

          <div className="rounded-2xl bg-[#130F1F] border border-white/10 p-4 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-[#F3CF65]" />
              Configure Daily &amp; Weekly Host Reward Tasks
            </h3>

            {[
              { label: 'Daily Reward Tasks', period: 'daily' as const, tasks: dailyTasks },
              { label: 'Weekly Reward Tasks', period: 'weekly' as const, tasks: weeklyTasks },
            ].map((group) => (
              <div key={group.period} className="space-y-2.5">
                <div className="text-xs font-bold text-[#F3CF65] uppercase tracking-wider">{group.label}</div>
                {group.tasks.map((t, idx) => (
                  <div
                    key={t.id}
                    className="rounded-xl bg-[#0D0A16] border border-white/10 p-3 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-center"
                  >
                    <input
                      type="text"
                      value={t.title}
                      onChange={(e) => updateTaskField(group.period, idx, { title: e.target.value })}
                      placeholder="Task title"
                      className="min-h-[40px] px-3 rounded-lg bg-[#130F1F] border border-white/15 text-xs text-white"
                    />
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[#9C92B6]">Target Diamonds</span>
                      <input
                        type="number"
                        min={100}
                        value={t.targetDiamonds}
                        onChange={(e) =>
                          updateTaskField(group.period, idx, { targetDiamonds: Math.max(100, Number(e.target.value) || 100) })
                        }
                        className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#130F1F] border border-white/15 text-xs font-mono-num text-white"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[#9C92B6]">Reward Bonus 💎</span>
                      <input
                        type="number"
                        min={10}
                        value={t.rewardDiamonds}
                        onChange={(e) =>
                          updateTaskField(group.period, idx, { rewardDiamonds: Math.max(10, Number(e.target.value) || 10) })
                        }
                        className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#130F1F] border border-white/15 text-xs font-mono-num text-[#F3CF65]"
                      />
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs text-[#D8CCF0]">
                      <input
                        type="checkbox"
                        checked={t.enabled}
                        onChange={(e) => updateTaskField(group.period, idx, { enabled: e.target.checked })}
                        className="w-4 h-4 accent-[#D4AF37]"
                      />
                      Enabled
                    </label>
                  </div>
                ))}
              </div>
            ))}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="min-h-[44px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center gap-1.5"
              >
                {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save All Host Center Settings
              </button>
            </div>
          </div>
        </form>
      )}

      {/* HOST EDIT MODAL */}
      {editingHostId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#161026] border border-[#D4AF37]/40 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#F3CF65]">Manage Host &amp; Agent</h3>
              <button
                type="button"
                onClick={() => setEditingHostId(null)}
                className="min-h-[36px] min-w-[36px] rounded-lg bg-white/10 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveHostRecord} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#B6ACC8]">Unique Host ID</span>
                  <input
                    type="text"
                    value={editHostCode}
                    onChange={(e) => setEditHostCode(e.target.value)}
                    placeholder="HJ-123456"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-[#F3CF65]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#B6ACC8]">Host / Agent Status</span>
                  <select
                    value={editHostStatus}
                    onChange={(e) => setEditHostStatus(e.target.value as HostStatus)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                  >
                    <option value="member">Member</option>
                    <option value="host">Official Host</option>
                    <option value="agent">Verified Agent</option>
                    <option value="agency_owner">Agency Owner</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#B6ACC8]">Assign Supervising Agent</span>
                  <select
                    value={editAgencyId}
                    onChange={(e) => setEditAgencyId(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                  >
                    <option value="">Independent (None)</option>
                    {agentsList
                      .filter((a) => a.id !== editingHostId)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.displayName} (@{a.username})
                        </option>
                      ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#B6ACC8]">Commission Rate (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={editCommRate}
                    onChange={(e) => setEditCommRate(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[#B6ACC8]">Agency Name</span>
                <input
                  type="text"
                  maxLength={48}
                  value={editAgencyName}
                  onChange={(e) => setEditAgencyName(e.target.value)}
                  placeholder="e.g. Royal Jutt Star Agency"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                />
              </label>

              <div className="grid grid-cols-2 gap-3 pt-1 border-t border-white/10">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#B6ACC8]">Adjust Diamonds (+/-)</span>
                  <input
                    type="number"
                    value={editDiamondsDelta}
                    onChange={(e) => setEditDiamondsDelta(e.target.value)}
                    placeholder="e.g. 5000 or -500"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#B6ACC8]">Adjustment Note</span>
                  <input
                    type="text"
                    value={editAdjustReason}
                    onChange={(e) => setEditAdjustReason(e.target.value)}
                    placeholder="Bonus / correction"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingHostId(null)}
                  className="min-h-[42px] px-4 rounded-xl bg-white/10 text-xs font-bold text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingHost}
                  className="min-h-[42px] px-5 rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold inline-flex items-center gap-1.5"
                >
                  {savingHost && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Host Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
