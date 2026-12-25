import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Coins,
  Crown,
  Dices,
  ImagePlus,
  Megaphone,
  Plus,
  Radio,
  RotateCcw,
  Save,
  Search,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  adjustUserCoinsApi,
  assignAgencyHostApi,
  assignBdAgencyApi,
  createAnnouncementApi,
  deleteRoomApi,
  distributeCoinsAllApi,
  distributeCoinsApi,
  fetchAdminFruitWheelDashboard,
  fetchControlDashboard,
  fetchControlLedgerApi,
  fetchPlayStoreConfigApi,
  fetchTwaManifestJsonApi,
  resetUserDailyCooldownApi,
  savePlayStoreConfigApi,
  toggleUserBanApi,
  updateCoinPolicyApi,
  updateDailyRewardsApi,
  updateFruitWheelSettingsApi,
  updateRoomControlApi,
  updateRoomPolicyApi,
  updateRoomSeatsApi,
  updateUserRoleApi,
  updateUserVipApi,
  uploadRoomThemeApi,
  type ControlFinancialReport,
} from '../services/api';
import { DECORATION_CATALOG } from '../shared/decorations';
import {
  AVATAR_OPTIONS,
  MEMBERSHIP_LEVEL_LABELS,
  ROLE_LABELS,
  VIP_TIER_LABELS,
  type AdminAuditRecord,
  type CoinAdjustmentRequest,
  type CoinLedgerCategory,
  type CoinPackageItem,
  type CoinPolicySettings,
  type CoinQuotaStatus,
  type CoinSaleRecord,
  type CustomFrameDefinition,
  type CustomRoleDefinition,
  type DailyRewardSettings,
  type FruitWheelRoundRecord,
  type FruitWheelSettings,
  type GlobalCoinLedgerRecord,
  type MembershipLevel,
  type PublicUser,
  type RoomEntryPolicy,
  type RoomSummary,
  type StaffPermission,
  type UserPrivilegeGrant,
  type UserProfile,
  type UserRole,
  type VipTier,
} from '../shared/types';
import {
  ApprovalsReportsTab,
  CoinPackagesSellerTab,
  ConfirmActionModal,
  StaffPermissionsTab,
  type PendingConfirmAction,
} from './AdvancedAdminTabs';
import { FrameStudioTab } from './FrameStudioTab';
import { AdminGiftControlTab } from './AdminGiftControlTab';
import { AdminGamesControlTab } from './AdminGamesControlTab';
import { AdminProgressionControlTab } from './AdminProgressionControlTab';
import { AdminSafetyModerationTab } from './AdminSafetyModerationTab';
import { AdminCoinExchangeTab } from './AdminCoinExchangeTab';
import { AdminHostCenterTab } from './AdminHostCenterTab';

interface ControlPanelViewProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onJoinRoom: (room: RoomSummary) => void;
  onRoomsChanged: () => void;
  onNotify: (msg: string) => void;
}

type ControlSubTab =
  | 'users'
  | 'staff'
  | 'frames'
  | 'gifts'
  | 'progression'
  | 'coin_exchange'
  | 'host_center'
  | 'games_control'
  | 'packages'
  | 'treasury'
  | 'agency'
  | 'rooms'
  | 'reports'
  | 'fruitwheel'
  | 'dailyrewards'
  | 'playstore'
  | 'safety'
  | 'audit';

export const ControlPanelView: React.FC<ControlPanelViewProps> = ({
  user,
  onUserUpdated,
  onJoinRoom,
  onRoomsChanged,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<ControlSubTab>(
    user.role === 'coin_seller' ? 'packages' : user.role === 'agency' ? 'agency' : 'users'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalRooms: 0,
    totalCoins: 0,
    totalGiftsValue: 0,
    totalAgencies: 0,
    totalBds: 0,
    totalAdmins: 0,
    minted24h: 0,
    deducted24h: 0,
  });
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [bdList, setBdList] = useState<PublicUser[]>([]);
  const [agencyList, setAgencyList] = useState<PublicUser[]>([]);
  const [hierarchyHosts, setHierarchyHosts] = useState<PublicUser[]>([]);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditRecord[]>([]);
  const [customRoles, setCustomRoles] = useState<CustomRoleDefinition[]>([]);
  const [staffList, setStaffList] = useState<PublicUser[]>([]);
  const [customFrames, setCustomFrames] = useState<CustomFrameDefinition[]>([]);
  const [privilegeGrants, setPrivilegeGrants] = useState<UserPrivilegeGrant[]>([]);
  const [coinPackages, setCoinPackages] = useState<CoinPackageItem[]>([]);
  const [coinSales, setCoinSales] = useState<CoinSaleRecord[]>([]);
  const [pendingRequests, setPendingRequests] = useState<CoinAdjustmentRequest[]>([]);
  const [financialReports, setFinancialReports] = useState<ControlFinancialReport | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);
  const [roomPolicyDrafts, setRoomPolicyDrafts] = useState<Record<string, RoomEntryPolicy>>({});
  const [roomMetaDrafts, setRoomMetaDrafts] = useState<
    Record<string, { name: string; roomNumber: string; topic: string; themeId: string }>
  >({});
  const [uploadingRoomBgId, setUploadingRoomBgId] = useState<string | null>(null);
  const [broadcastCoinsAmount, setBroadcastCoinsAmount] = useState('1000000');
  const [broadcastCoinsReason, setBroadcastCoinsReason] = useState('Owner Royal Gift to Everyone');
  const [broadcastMsgTitle, setBroadcastMsgTitle] = useState('');
  const [broadcastMsgText, setBroadcastMsgText] = useState('');
  const [broadcastMsgPinned, setBroadcastMsgPinned] = useState(true);
  const [sendingBroadcastMsg, setSendingBroadcastMsg] = useState(false);

  // Coin Treasury, Quota Policy & Global Ledger state
  const [coinPolicy, setCoinPolicy] = useState<CoinPolicySettings>({
    adminMaxDelta: 50000000,
    managerMaxDelta: 10000000,
    sensitiveApprovalThreshold: 5000000,
    bdMaxPerTransfer: 1000000,
    bdDailyLimit: 5000000,
    agencyMaxPerTransfer: 500000,
    agencyDailyLimit: 2000000,
    agencyUsesOwnBalance: false,
  });
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [myCoinQuota, setMyCoinQuota] = useState<CoinQuotaStatus>({
    unlimited: true,
    maxPerTransfer: 50000000,
    dailyLimit: 0,
    used24h: 0,
    remaining24h: 50000000,
    usesOwnBalance: false,
  });
  const [ledgerRows, setLedgerRows] = useState<GlobalCoinLedgerRecord[]>([]);
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerCategory, setLedgerCategory] = useState<'all' | CoinLedgerCategory>('all');
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [quickCoinUser, setQuickCoinUser] = useState('');
  const [quickCoinAmount, setQuickCoinAmount] = useState('100000');
  const [quickCoinReason, setQuickCoinReason] = useState('Royal Coin Distribution');
  const [quickCoinExactMode, setQuickCoinExactMode] = useState(false);
  const [sendingQuickCoins, setSendingQuickCoins] = useState(false);

  const [coinTarget, setCoinTarget] = useState<PublicUser | null>(null);
  const [coinDeltaInput, setCoinDeltaInput] = useState('100000');
  const [coinReasonInput, setCoinReasonInput] = useState('Royal Control Grant');
  const [coinModalExactMode, setCoinModalExactMode] = useState(false);

  // BD -> Agency -> Host hierarchy controls
  const [selectedBdFilter, setSelectedBdFilter] = useState<string>('all');
  const [selectedAgencyFilter, setSelectedAgencyFilter] = useState<string>('all');
  const [bdAssignAgencyInput, setBdAssignAgencyInput] = useState('');
  const [bdAssignTargetBdId, setBdAssignTargetBdId] = useState('');
  const [agencyUsernameInput, setAgencyUsernameInput] = useState('');
  const [hostTargetAgencyId, setHostTargetAgencyId] = useState('');

  // Fruit Wheel & Daily Rewards Admin state
  const [fwSettings, setFwSettings] = useState<FruitWheelSettings>({
    enabled: true,
    minBet: 10000,
    maxBet: 5000000,
    watermelonMultiplier: 2,
    plumMultiplier: 2,
    sevenMultiplier: 8,
    watermelonWeight: 45,
    plumWeight: 45,
    sevenWeight: 10,
  });
  const [dailySettings, setDailySettings] = useState<DailyRewardSettings>({ enabled: true, amount: 1000000 });
  const [fwStats, setFwStats] = useState({ totalSpins: 0, totalWagered: 0, totalPaidOut: 0 });
  const [fwBets, setFwBets] = useState<FruitWheelRoundRecord[]>([]);
  const [fwSearch, setFwSearch] = useState('');
  const [savingFw, setSavingFw] = useState(false);
  const [savingDaily, setSavingDaily] = useState(false);

  // Play Store TWA & Digital Asset Links state
  const [psPackageName, setPsPackageName] = useState('com.royaljutt.app');
  const [psFingerprintsText, setPsFingerprintsText] = useState('');
  const [psVersionName, setPsVersionName] = useState('1.0.0');
  const [psVersionCode, setPsVersionCode] = useState('1');
  const [psSupportEmail, setPsSupportEmail] = useState('saabj7791@gmail.com');
  const [savingPs, setSavingPs] = useState(false);

  const actorId = user.id;

  const isOwner = Boolean(
    typeof user.email === 'string' &&
      user.email.trim().toLowerCase() === 'saabj7791@gmail.com'
  );
  const hasControlRole =
    isOwner ||
    ['super_admin', 'manager', 'admin', 'coin_seller', 'bd', 'agency'].includes(user.role);
  const effectivePerms = user.effectivePermissions || user.permissions || [];
  const hasPerm = useCallback(
    (p: StaffPermission) => isOwner || effectivePerms.includes(p),
    [isOwner, effectivePerms]
  );
  const isAdminOrSuper = user.role === 'super_admin' || user.role === 'manager' || user.role === 'admin' || isOwner;

  const loadFruitWheelAdmin = useCallback(async (query = '') => {
    if (!isAdminOrSuper) return;
    try {
      const res = await fetchAdminFruitWheelDashboard(query);
      setFwSettings(res.settings);
      setDailySettings(res.dailyReward);
      setFwStats(res.stats);
      setFwBets(res.bets);
    } catch {
      // ignore
    }
  }, [isAdminOrSuper]);

  const loadLedger = useCallback(async (q = ledgerSearch, cat: 'all' | CoinLedgerCategory = ledgerCategory) => {
    setLedgerLoading(true);
    try {
      const res = await fetchControlLedgerApi(q, cat);
      setLedgerRows(res.ledger);
      setMyCoinQuota(res.quota);
      setStats((s) => ({ ...s, minted24h: res.stats24h.minted24h, deducted24h: res.stats24h.deducted24h }));
    } catch {
      // ignore
    } finally {
      setLedgerLoading(false);
    }
  }, [ledgerSearch, ledgerCategory]);

  const loadDashboard = useCallback(async (query = '') => {
    if (!isOwner && !hasPerm('manage_users')) return;
    setDashboardLoading(true);
    try {
      const data = await fetchControlDashboard(query);
      setStats(data.stats);
      setUsers(data.users);
      setBdList(data.bdList);
      setAgencyList(data.agencyList);
      setHierarchyHosts(data.hierarchyHosts);
      setRooms(data.rooms);
      setAuditLogs(data.auditLogs);
      setCoinPolicy(data.coinPolicy);
      setMyCoinQuota(data.myCoinQuota);
      setLedgerRows(data.recentLedger);
      setCustomRoles(data.customRoles || []);
      setStaffList(data.staffList || []);
      setCustomFrames(data.customFrames || []);
      setPrivilegeGrants(data.privilegeGrants || []);
      setCoinPackages(data.coinPackages || []);
      setCoinSales(data.coinSales || []);
      setPendingRequests(data.pendingRequests || []);
      setFinancialReports(data.reports || null);
      const nextDrafts: Record<string, RoomEntryPolicy> = {};
      const nextMetaDrafts: Record<string, { name: string; roomNumber: string; topic: string; themeId: string }> = {};
      for (const rm of data.rooms) {
        nextDrafts[rm.id] = rm.entryPolicy || { mode: 'open', minMembershipLevel: 'vip', allowedUserIds: [] };
        nextMetaDrafts[rm.id] = {
          name: rm.name,
          roomNumber: rm.roomNumber || '',
          topic: rm.topic,
          themeId: rm.themeId || 'velvet_magenta',
        };
      }
      setRoomPolicyDrafts(nextDrafts);
      setRoomMetaDrafts(nextMetaDrafts);

      if (data.bdList.length > 0 && !bdAssignTargetBdId) {
        setBdAssignTargetBdId(data.bdList[0].id);
      }
      if (data.agencyList.length > 0 && !hostTargetAgencyId) {
        setHostTargetAgencyId(data.agencyList[0].id);
      }
      if (hasPerm('manage_games_gifts')) {
        loadFruitWheelAdmin(fwSearch);
      }
      if (isOwner) {
        fetchPlayStoreConfigApi()
          .then((res) => {
            setPsPackageName(res.config.packageName);
            setPsFingerprintsText(res.config.sha256Fingerprints.join('\n'));
            setPsVersionName(res.config.versionName);
            setPsVersionCode(String(res.config.versionCode));
            setPsSupportEmail(res.config.supportEmail);
          })
          .catch(() => {});
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load control dashboard.');
    } finally {
      setDashboardLoading(false);
    }
  }, [user.role, isOwner, hasPerm, fwSearch, bdAssignTargetBdId, hostTargetAgencyId, loadFruitWheelAdmin, onNotify]);

  useEffect(() => {
    if (hasControlRole) {
      loadDashboard(searchQuery);
      if (user.role === 'agency' && subTab !== 'agency' && subTab !== 'treasury') {
        setSubTab('agency');
      } else if (user.role === 'coin_seller' && subTab !== 'packages' && subTab !== 'reports') {
        setSubTab('packages');
      }
    }
  }, [hasControlRole, user.role]); // eslint-disable-line react-hooks/exhaustive-deps

  const getAssignableRolesForTarget = (target: PublicUser): UserRole[] => {
    if (isOwner && target.id === user.id) return [target.role];
    if (isOwner || user.role === 'super_admin') {
      return ['super_admin', 'manager', 'admin', 'coin_seller', 'bd', 'agency', 'user'];
    }
    if (user.role === 'manager') {
      if (['super_admin', 'manager'].includes(target.role)) return [target.role];
      return ['admin', 'bd', 'agency', 'user'];
    }
    if (user.role === 'admin') {
      if (['super_admin', 'manager', 'admin'].includes(target.role)) return [target.role];
      return ['bd', 'agency', 'user'];
    }
    if (user.role === 'bd') {
      if (['super_admin', 'manager', 'admin', 'coin_seller', 'bd'].includes(target.role)) return [target.role];
      return ['agency', 'user'];
    }
    return [target.role];
  };

  const canModifyTargetRole = (target: PublicUser): boolean => {
    if (isOwner && target.id === user.id) return false;
    if (isOwner || user.role === 'super_admin') return true;
    if (user.role === 'manager') return !['super_admin', 'manager'].includes(target.role);
    if (user.role === 'admin') return !['super_admin', 'manager', 'admin'].includes(target.role);
    if (user.role === 'bd') return !['super_admin', 'manager', 'admin', 'coin_seller', 'bd'].includes(target.role);
    return false;
  };

  const handleRoleChange = (target: PublicUser, nextRole: UserRole) => {
    setPendingConfirm({
      title: `Change Role for ${target.displayName}?`,
      message: `Update @${target.username} from ${ROLE_LABELS[target.role]} to ${ROLE_LABELS[nextRole]}.`,
      confirmLabel: 'Update Role',
      destructive: nextRole === 'user',
      onConfirm: async () => {
        try {
          const res = await updateUserRoleApi(target.id, nextRole);
          setUsers((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
          if (actorId === target.id) {
            onUserUpdated({ ...user, role: res.user.role });
          }
          onNotify(`${target.displayName} is now ${ROLE_LABELS[nextRole]}.`);
          loadDashboard(searchQuery);
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Role update failed.');
        }
      },
    });
  };

  const handleVipChange = async (target: PublicUser, nextTier: VipTier) => {
    try {
      const res = await updateUserVipApi(target.id, nextTier);
      setUsers((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
      if (actorId === target.id) {
        onUserUpdated({ ...user, vipTier: res.user.vipTier });
      }
      onNotify(`${target.displayName} VIP status set to ${VIP_TIER_LABELS[nextTier]}.`);
      loadDashboard(searchQuery);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'VIP update failed.');
    }
  };

  const executeApplyCoins = async (target: PublicUser, rawVal: number, reason: string, exactMode: boolean) => {
    try {
      const res = await adjustUserCoinsApi(
        target.id,
        exactMode ? undefined : rawVal,
        reason,
        exactMode ? rawVal : undefined
      );
      if (res.pendingApproval) {
        onNotify(`Sensitive coin adjustment (${rawVal.toLocaleString()}) queued for Owner approval.`);
        setCoinTarget(null);
        setCoinModalExactMode(false);
        loadDashboard(searchQuery);
        return;
      }
      if (res.user) {
        setUsers((prev) => prev.map((u) => (u.id === target.id ? res.user! : u)));
        if (actorId === target.id) {
          onUserUpdated({ ...user, coins: res.user.coins });
        } else if (res.actorCoins !== undefined && res.actorCoins !== user.coins && user.role === 'agency') {
          onUserUpdated({ ...user, coins: res.actorCoins });
        }
        onNotify(
          exactMode
            ? `Set ${target.displayName}'s wallet to ${res.user.coins.toLocaleString()} coins.`
            : `Adjusted ${target.displayName} by ${rawVal >= 0 ? '+' : ''}${rawVal.toLocaleString()} coins.`
        );
      }
      if (res.quota) setMyCoinQuota(res.quota);
      setCoinTarget(null);
      setCoinModalExactMode(false);
      loadDashboard(searchQuery);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Coin adjustment failed.');
    }
  };

  const handleApplyCoins = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coinTarget) return;
    const rawVal = Number(coinDeltaInput);
    if (!Number.isFinite(rawVal) || (!coinModalExactMode && rawVal === 0) || (coinModalExactMode && rawVal < 0)) {
      onNotify(coinModalExactMode ? 'Enter a valid non-negative balance.' : 'Enter a non-zero coin adjustment.');
      return;
    }
    if (coinModalExactMode || Math.abs(rawVal) >= 1_000_000) {
      const targetSnap = coinTarget;
      const reasonSnap = coinReasonInput || 'Treasury Control';
      const exactSnap = coinModalExactMode;
      setPendingConfirm({
        title: exactSnap ? `Set Exact Balance for ${targetSnap.displayName}?` : `Confirm ${rawVal >= 0 ? '+' : ''}${rawVal.toLocaleString()} Coin Adjustment`,
        message: `Target: @${targetSnap.username}. Reason: "${reasonSnap}".`,
        confirmLabel: 'Apply Coin Change',
        destructive: rawVal < 0,
        onConfirm: () => executeApplyCoins(targetSnap, rawVal, reasonSnap, exactSnap),
      });
      return;
    }
    await executeApplyCoins(coinTarget, rawVal, coinReasonInput || 'Treasury Control', false);
  };

  const handleQuickDistributeCoins = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = quickCoinUser.trim();
    const rawVal = Number(quickCoinAmount);
    if (!id) {
      onNotify('Enter a recipient @username or email.');
      return;
    }
    if (!Number.isFinite(rawVal) || (!quickCoinExactMode && rawVal === 0) || (quickCoinExactMode && rawVal < 0)) {
      onNotify(quickCoinExactMode ? 'Enter a valid balance.' : 'Enter a non-zero coin amount.');
      return;
    }
    setSendingQuickCoins(true);
    try {
      const res = await distributeCoinsApi({
        identifier: id,
        delta: quickCoinExactMode ? undefined : rawVal,
        setExactBalance: quickCoinExactMode ? rawVal : undefined,
        reason: quickCoinReason.trim() || `${ROLE_LABELS[user.role]} Coin Transfer`,
      });
      if (res.pendingApproval) {
        setQuickCoinUser('');
        onNotify('Sensitive coin adjustment exceeds threshold — queued for Owner approval!');
        loadDashboard(searchQuery);
        return;
      }
      if (res.quota) setMyCoinQuota(res.quota);
      if (res.user) {
        if (actorId === res.user.id) {
          onUserUpdated({ ...user, coins: res.user.coins });
        } else if (user.role === 'agency' && res.actorCoins !== undefined && res.actorCoins !== user.coins) {
          onUserUpdated({ ...user, coins: res.actorCoins });
        }
        onNotify(
          quickCoinExactMode
            ? `Updated @${res.user.username} wallet to ${res.user.coins.toLocaleString()} coins.`
            : `Sent ${rawVal >= 0 ? '+' : ''}${rawVal.toLocaleString()} coins to @${res.user.username}.`
        );
      }
      setQuickCoinUser('');
      loadDashboard(searchQuery);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Coin distribution failed.');
    } finally {
      setSendingQuickCoins(false);
    }
  };

  const handleSaveCoinPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPolicy(true);
    try {
      const res = await updateCoinPolicyApi(coinPolicy);
      setCoinPolicy(res.coinPolicy);
      onNotify('Role coin limits and distribution quotas updated!');
      loadDashboard(searchQuery);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save coin policy.');
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleToggleBan = (target: PublicUser) => {
    const nextBanned = !target.isBanned;
    setPendingConfirm({
      title: nextBanned ? `Suspend ${target.displayName}?` : `Restore ${target.displayName}?`,
      message: nextBanned
        ? `Suspending @${target.username} revokes login and voice room access until restored.`
        : `Restore active account privileges for @${target.username}.`,
      confirmLabel: nextBanned ? 'Suspend Account' : 'Restore Account',
      destructive: nextBanned,
      onConfirm: async () => {
        try {
          const res = await toggleUserBanApi(target.id, nextBanned);
          setUsers((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
          onNotify(nextBanned ? `Suspended ${target.displayName}.` : `Restored ${target.displayName}.`);
          loadDashboard(searchQuery);
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Unable to change account status.');
        }
      },
    });
  };

  const handleAssignBdAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bdAssignAgencyInput.trim()) return;
    try {
      const bdIdToUse = user.role === 'bd' ? user.id : bdAssignTargetBdId || undefined;
      const res = await assignBdAgencyApi(bdAssignAgencyInput.trim(), bdIdToUse, false);
      setBdAssignAgencyInput('');
      onNotify(`Assigned @${res.user.username} as an Agency under BD network.`);
      loadDashboard(searchQuery);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to assign agency to BD.');
    }
  };

  const handleUnlinkBdAgency = async (agency: PublicUser) => {
    try {
      await assignBdAgencyApi(agency.id, undefined, true);
      onNotify(`Unlinked @${agency.username} from BD manager.`);
      loadDashboard(searchQuery);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to unlink agency.');
    }
  };

  const handleAssignAgencyHost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agencyUsernameInput.trim()) return;
    try {
      const targetAgencyId =
        user.role === 'agency'
          ? user.id
          : selectedAgencyFilter !== 'all'
            ? selectedAgencyFilter
            : hostTargetAgencyId || undefined;
      const res = await assignAgencyHostApi(agencyUsernameInput.trim(), false, targetAgencyId);
      setAgencyUsernameInput('');
      onNotify(`Added @${res.user.username} as a Host.`);
      loadDashboard(searchQuery);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to add host to agency.');
    }
  };

  const handleRemoveAgencyHost = async (host: PublicUser) => {
    try {
      await assignAgencyHostApi(host.id, true);
      onNotify(`Removed @${host.username} from agency roster.`);
      loadDashboard(searchQuery);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to remove host.');
    }
  };

  const handleResizeRoom = async (room: RoomSummary, seats: number) => {
    try {
      await updateRoomSeatsApi(room.id, seats);
      setRooms((prev) => prev.map((r) => (r.id === room.id ? { ...r, maxSeats: seats } : r)));
      onRoomsChanged();
      onNotify(`${room.name} updated to ${seats} mic seats.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update seats.');
    }
  };

  const handleDeleteRoom = (room: RoomSummary) => {
    setPendingConfirm({
      title: `Close Room "${room.name}"?`,
      message: 'This permanently closes the voice lounge and disconnects active listeners.',
      confirmLabel: 'Close Room',
      destructive: true,
      onConfirm: async () => {
        try {
          await deleteRoomApi(room.id);
          setRooms((prev) => prev.filter((r) => r.id !== room.id));
          onRoomsChanged();
          onNotify(`Closed room "${room.name}".`);
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Unable to close room.');
        }
      },
    });
  };

  const handleSavePlayStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPs(true);
    try {
      const res = await savePlayStoreConfigApi({
        packageName: psPackageName.trim(),
        sha256FingerprintsText: psFingerprintsText,
        versionName: psVersionName.trim(),
        versionCode: Number(psVersionCode) || 1,
        supportEmail: psSupportEmail.trim(),
      });
      setPsPackageName(res.config.packageName);
      setPsFingerprintsText(res.config.sha256Fingerprints.join('\n'));
      setPsVersionName(res.config.versionName);
      setPsVersionCode(String(res.config.versionCode));
      setPsSupportEmail(res.config.supportEmail);
      onNotify('Play Store TWA & Asset Links updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save Play Store config.');
    } finally {
      setSavingPs(false);
    }
  };

  const handleDownloadTwaManifest = async () => {
    try {
      const data = await fetchTwaManifestJsonApi();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'twa-manifest.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      onNotify('Downloaded twa-manifest.json for Bubblewrap.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to export twa-manifest.json');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-24 md:pb-12 space-y-6">
      {/* Header & Role Status */}
      <section className="p-5 sm:p-6 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/30 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#7C3AED]/25 border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-[#F3CF65]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3CF65]">
                  Royal Control Center
                </h1>
                <span className="px-2.5 py-0.5 rounded-lg bg-[#D4AF37] text-[#09080D] text-xs font-bold uppercase tracking-wider">
                  {isOwner ? 'OWNER' : ROLE_LABELS[user.role]}
                </span>
              </div>
              <p className="text-xs text-[#A89EC0] mt-0.5">
                Full authority hierarchy: Super Admin → Admin → BD → Agency → Member · 30-seat room control
              </p>
            </div>
          </div>
        </div>

      </section>

      {!hasControlRole ? (
        <section className="p-8 rounded-2xl bg-[#130F1F] border border-white/10 text-center space-y-2">
          <Shield className="w-10 h-10 text-[#7C3AED] mx-auto" />
          <h2 className="font-display text-lg font-bold text-white">Staff or Agency Role Required</h2>
          <p className="text-xs text-[#A89EC0] max-w-md mx-auto">
            Your account is currently a standard Member. Ask the Owner to grant staff access to your Royal Jutt account.
          </p>
        </section>
      ) : (
        <>
          {/* Summary Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-[#130F1F] border border-white/10">
              <div className="text-[11px] text-[#A89EC0]">Total Members</div>
              <div className="font-mono-num text-xl font-bold text-white mt-1">
                {stats.totalUsers.toLocaleString()}
              </div>
              <div className="text-[11px] text-[#C4B5FD] mt-0.5">
                {stats.totalAdmins} Admins · {stats.totalBds} BDs · {stats.totalAgencies} Agencies
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-[#130F1F] border border-white/10">
              <div className="text-[11px] text-[#A89EC0]">Economy Supply</div>
              <div className="font-mono-num text-xl font-bold text-[#F3CF65] mt-1">
                {stats.totalCoins.toLocaleString()}
              </div>
              <div className="text-[11px] font-mono-num text-emerald-400 mt-0.5">
                +{stats.minted24h.toLocaleString()} / -{stats.deducted24h.toLocaleString()} (24h)
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-[#130F1F] border border-white/10">
              <div className="text-[11px] text-[#A89EC0]">Gift Volume</div>
              <div className="font-mono-num text-xl font-bold text-[#C4B5FD] mt-1">
                {stats.totalGiftsValue.toLocaleString()}
              </div>
              <div className="text-[11px] text-[#A89EC0] mt-0.5">All lounge gifts sent</div>
            </div>
            <div className="p-4 rounded-2xl bg-[#130F1F] border border-white/10">
              <div className="text-[11px] text-[#A89EC0]">Active Voice Rooms</div>
              <div className="font-mono-num text-xl font-bold text-white mt-1">
                {stats.totalRooms.toLocaleString()}
              </div>
              <div className="text-[11px] text-[#A89EC0] mt-0.5">Up to 30 mic seats per room</div>
            </div>
          </div>

          {/* Sub-navigation Tabs (Role & Permission Driven) */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#130F1F] border border-white/10 overflow-x-auto">
            {user.role !== 'agency' && user.role !== 'coin_seller' && (
              <button
                type="button"
                onClick={() => setSubTab('users')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'users' ? 'bg-[#7C3AED] text-white' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                Users &amp; Roles
              </button>
            )}
            {(isOwner || hasPerm('manage_staff') || hasPerm('manage_assigned_admins')) && (
              <button
                type="button"
                onClick={() => setSubTab('staff')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'staff' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                Staff &amp; Custom Roles
              </button>
            )}
            {(isOwner || user.role === 'admin' || hasPerm('assign_approved_frames') || hasPerm('create_custom_frames')) && (
              <button
                type="button"
                onClick={() => setSubTab('frames')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'frames' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                Frame Studio ({customFrames.length})
              </button>
            )}
            {(isOwner || hasPerm('sell_coin_packages') || user.role === 'coin_seller') && (
              <button
                type="button"
                onClick={() => setSubTab('packages')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'packages' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                Coin Packages &amp; Seller
              </button>
            )}
            {(isOwner || hasPerm('adjust_user_coins') || ['bd', 'agency'].includes(user.role)) && (
              <button
                type="button"
                onClick={() => setSubTab('treasury')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'treasury' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                Coins &amp; Ledger
              </button>
            )}
            {(isOwner || ['admin', 'bd', 'agency', 'manager'].includes(user.role)) && (
              <button
                type="button"
                onClick={() => setSubTab('agency')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'agency' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                BD &amp; Agencies ({hierarchyHosts.length})
              </button>
            )}
            {(isOwner || hasPerm('manage_rooms') || hasPerm('manage_room_entry')) && (
              <button
                type="button"
                onClick={() => setSubTab('rooms')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'rooms' ? 'bg-[#7C3AED] text-white' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                Rooms &amp; Entry ({rooms.length})
              </button>
            )}
            {(isOwner || hasPerm('view_reports') || hasPerm('approve_coin_requests') || user.role === 'coin_seller') && (
              <button
                type="button"
                onClick={() => setSubTab('reports')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'reports' ? 'bg-[#7C3AED] text-white' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                Approvals &amp; Reports{pendingRequests.filter((r) => r.status === 'pending').length > 0 ? ` (${pendingRequests.filter((r) => r.status === 'pending').length})` : ''}
              </button>
            )}
            {isOwner && (
              <button
                type="button"
                onClick={() => setSubTab('gifts')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'gifts' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                Gifts Control
              </button>
            )}
            {isOwner && (
              <button
                type="button"
                onClick={() => setSubTab('progression')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'progression' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                Levels &amp; Combo
              </button>
            )}
            {isAdminOrSuper && (
              <button
                type="button"
                onClick={() => setSubTab('coin_exchange')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'coin_exchange' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                Coin Exchange
              </button>
            )}
            {isAdminOrSuper && (
              <button
                type="button"
                onClick={() => setSubTab('host_center')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'host_center' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                Host Center
              </button>
            )}
            {(hasPerm('manage_games_gifts') || isOwner) && (
              <>
                <button
                  type="button"
                  onClick={() => setSubTab('games_control')}
                  className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    subTab === 'games_control' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
                  }`}
                >
                  Games Control
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('fruitwheel')}
                  className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    subTab === 'fruitwheel' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
                  }`}
                >
                  Fruit Wheel
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('dailyrewards')}
                  className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    subTab === 'dailyrewards' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
                  }`}
                >
                  Daily Rewards
                </button>
              </>
            )}
            {isOwner && (
              <button
                type="button"
                onClick={() => setSubTab('safety')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'safety' ? 'bg-rose-500 text-white' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                Safety Reports
              </button>
            )}
            {isOwner && (
              <button
                type="button"
                onClick={() => setSubTab('playstore')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'playstore' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                Play Store
              </button>
            )}
            {(isOwner || hasPerm('view_reports')) && (
              <button
                type="button"
                onClick={() => setSubTab('audit')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'audit' ? 'bg-[#7C3AED] text-white' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                Audit Log
              </button>
            )}
          </div>

          {subTab === 'staff' && (isOwner || hasPerm('manage_staff') || hasPerm('manage_assigned_admins')) && (
            <StaffPermissionsTab
              actor={user}
              staffList={staffList}
              customRoles={customRoles}
              rooms={rooms}
              onReload={() => loadDashboard(searchQuery)}
              onNotify={onNotify}
              onRequestConfirm={setPendingConfirm}
            />
          )}

          {subTab === 'frames' && (isOwner || user.role === 'admin' || hasPerm('assign_approved_frames') || hasPerm('create_custom_frames')) && (
            <FrameStudioTab
              actor={user}
              frames={customFrames}
              grants={privilegeGrants}
              users={users}
              canCreateFrames={isOwner || user.role === 'admin' || hasPerm('create_custom_frames')}
              onReload={() => loadDashboard(searchQuery)}
              onNotify={onNotify}
              onRequestConfirm={setPendingConfirm}
            />
          )}

          {subTab === 'gifts' && isOwner && (
            <AdminGiftControlTab
              actor={user}
              isOwner={isOwner}
              onNotify={onNotify}
              onRequestConfirm={setPendingConfirm}
            />
          )}

          {subTab === 'progression' && isOwner && (
            <AdminProgressionControlTab onNotify={onNotify} />
          )}

          {subTab === 'coin_exchange' && isAdminOrSuper && (
            <AdminCoinExchangeTab onNotify={onNotify} />
          )}

          {subTab === 'host_center' && isAdminOrSuper && (
            <AdminHostCenterTab onNotify={onNotify} />
          )}

          {subTab === 'safety' && isOwner && (
            <AdminSafetyModerationTab onNotify={onNotify} />
          )}

          {subTab === 'games_control' && (isOwner || hasPerm('manage_games_gifts')) && (
            <AdminGamesControlTab onNotify={onNotify} />
          )}

          {subTab === 'packages' && (isOwner || hasPerm('sell_coin_packages') || user.role === 'coin_seller') && (
            <CoinPackagesSellerTab
              actor={user}
              packages={coinPackages}
              sales={coinSales}
              onReload={() => loadDashboard(searchQuery)}
              onNotify={onNotify}
              onRequestConfirm={setPendingConfirm}
            />
          )}

          {subTab === 'reports' && (isOwner || hasPerm('view_reports') || hasPerm('approve_coin_requests') || user.role === 'coin_seller') && (
            <ApprovalsReportsTab
              pendingRequests={pendingRequests}
              reports={financialReports}
              canApprove={isOwner || hasPerm('approve_coin_requests')}
              onReload={() => loadDashboard(searchQuery)}
              onNotify={onNotify}
              onRequestConfirm={setPendingConfirm}
            />
          )}

          {/* Tab 1: Users, Roles & Coins */}
          {subTab === 'users' && user.role !== 'agency' && user.role !== 'coin_seller' && (
            <section className="p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-4">
              <div className="p-4 rounded-xl bg-[#0B0912] border border-[#D4AF37]/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Coins className="w-5 h-5 text-[#F3CF65]" />
                    <h3 className="text-sm font-bold text-[#F3CF65]">Quick Coin Sender &amp; Distributor</h3>
                  </div>
                  <span className="text-xs text-[#A89EC0]">
                    Your ID: <strong className="text-white font-mono">{user.id}</strong>{' '}
                    {user.role === 'super_admin' || user.isOwner ? (
                      <span className="text-[#F3CF65]">(∞ Unlimited Mint • Wallet: {user.coins.toLocaleString()})</span>
                    ) : (
                      <span>(Balance: {user.coins.toLocaleString()} coins)</span>
                    )}
                  </span>
                </div>
                <form onSubmit={handleQuickDistributeCoins} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={quickCoinUser}
                    onChange={(e) => setQuickCoinUser(e.target.value)}
                    placeholder="User ID or @username"
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#130F1F] border border-white/15 text-xs text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                  />
                  <input
                    type="number"
                    required
                    value={quickCoinAmount}
                    onChange={(e) => setQuickCoinAmount(e.target.value)}
                    placeholder="Coin amount (e.g. 1000000)"
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#130F1F] border border-white/15 text-xs font-mono-num text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                  />
                  <button
                    type="submit"
                    disabled={sendingQuickCoins}
                    className="min-h-[44px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] font-bold text-xs whitespace-nowrap"
                  >
                    {sendingQuickCoins ? 'Sending...' : '⚡ Send Coins Now'}
                  </button>
                </form>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadDashboard(searchQuery);
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#8E83A8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by username, display name or ID..."
                    className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={dashboardLoading}
                  className="min-h-[44px] px-5 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold whitespace-nowrap"
                >
                  {dashboardLoading ? 'Loading...' : 'Search Users'}
                </button>
              </form>

              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {users.map((u) => {
                  const assignableRoles = getAssignableRolesForTarget(u);
                  const canEditRole = canModifyTargetRole(u);
                  const canBan =
                    (user.role === 'super_admin' || (user.role === 'admin' && u.role !== 'super_admin' && u.role !== 'admin')) &&
                    u.id !== user.id;

                  return (
                    <div
                      key={u.id}
                      className={`p-3.5 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                        u.isBanned ? 'bg-rose-950/20 border-rose-500/40' : 'bg-[#0B0912] border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={u.avatarUrl || AVATAR_OPTIONS[0].url}
                          alt={u.displayName}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-xl object-cover border border-[#D4AF37]/40 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="text-sm font-bold text-white truncate">{u.displayName}</span>
                            <span className="text-xs text-[#8E83A8]">@{u.username}</span>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#C4B5FD]">
                              · {isOwner && u.id === user.id ? 'OWNER' : ROLE_LABELS[u.role]}
                            </span>
                            {u.vipTier !== 'none' && (
                              <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[#F3CF65] text-[10px] font-bold uppercase">
                                {VIP_TIER_LABELS[u.vipTier]}
                              </span>
                            )}
                            {u.isBanned && (
                              <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold uppercase">
                                Suspended
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-[#8E83A8] mt-0.5 truncate">
                            ID: <strong className="text-white">{u.id}</strong>
                          </div>
                          <div className="text-xs text-[#B6ACC8] font-mono-num mt-0.5">
                            {u.coins.toLocaleString()} coins · {u.giftsReceivedValue.toLocaleString()} gifts · {u.wins} wins
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Role for ${u.displayName}`}
                          value={u.role}
                          disabled={!canEditRole}
                          onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                          className="min-h-[44px] px-3 rounded-lg bg-[#130F1F] border border-white/15 text-xs text-white focus:outline-none focus:border-[#D4AF37] disabled:opacity-50"
                        >
                          {assignableRoles.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </select>

                        {isAdminOrSuper && (
                          <select
                            aria-label={`VIP tier for ${u.displayName}`}
                            value={u.vipTier || 'none'}
                            onChange={(e) => handleVipChange(u, e.target.value as VipTier)}
                            className="min-h-[44px] px-3 rounded-lg bg-[#130F1F] border border-[#D4AF37]/30 text-xs text-[#F3CF65] focus:outline-none focus:border-[#D4AF37]"
                          >
                            <option value="none">Standard</option>
                            <option value="vip">VIP (+10% Daily)</option>
                            <option value="svip">SVIP (+25% & Priority)</option>
                          </select>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setCoinTarget(u);
                            setCoinModalExactMode(false);
                            setCoinDeltaInput(user.role === 'bd' ? '100000' : '1000000');
                          }}
                          className="min-h-[44px] px-3 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/30 border border-[#D4AF37]/40 text-[#F3CF65] text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Coins className="w-3.5 h-3.5" />
                          Coins
                        </button>

                        {isAdminOrSuper && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await resetUserDailyCooldownApi(u.id);
                                onNotify(`Reset daily reward cooldown for ${u.displayName}.`);
                              } catch (err) {
                                onNotify(err instanceof Error ? err.message : 'Unable to reset daily reward.');
                              }
                            }}
                            title="Allow user to claim daily bonus again"
                            className="min-h-[44px] px-3 rounded-lg bg-[#7C3AED]/20 hover:bg-[#7C3AED]/35 border border-[#7C3AED]/40 text-[#C4B5FD] text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reset Daily
                          </button>
                        )}

                        {canBan && (
                          <button
                            type="button"
                            onClick={() => handleToggleBan(u)}
                            className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border ${
                              u.isBanned
                                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                                : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                            }`}
                          >
                            {u.isBanned ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                            {u.isBanned ? 'Unban' : 'Suspend'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Tab 2: Coin Treasury, Quotas & Global Ledger */}
          {subTab === 'treasury' && (
            <div className="space-y-6">
              {/* Role Quota Summary */}
              <section className="p-5 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/25 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#F3CF65]">
                      {ROLE_LABELS[user.role]} Coin Distribution Authority
                    </h2>
                    <p className="text-xs text-[#A89EC0]">
                      {user.role === 'super_admin'
                        ? 'Full unlimited treasury minting, deductions, exact balance overrides, and global role quota controls.'
                        : user.role === 'admin'
                          ? `Adjust BD, Agency, and Member wallets up to ±${myCoinQuota.maxPerTransfer.toLocaleString()} coins per action.`
                          : user.role === 'bd'
                            ? `Grant up to ${myCoinQuota.maxPerTransfer.toLocaleString()} coins per transfer to your Agencies and Hosts (24h cap: ${myCoinQuota.dailyLimit.toLocaleString()}).`
                            : `Reward your active Hosts up to ${myCoinQuota.maxPerTransfer.toLocaleString()} coins per transfer (24h cap: ${myCoinQuota.dailyLimit.toLocaleString()}${myCoinQuota.usesOwnBalance ? ', funded from your wallet' : ''}).`}
                    </p>
                  </div>
                  <div className="text-right font-mono-num shrink-0">
                    {myCoinQuota.unlimited ? (
                      <div className="text-sm font-bold text-emerald-400">
                        Max / Action: {myCoinQuota.maxPerTransfer.toLocaleString()}
                      </div>
                    ) : (
                      <>
                        <div className="text-sm font-bold text-[#F3CF65]">
                          {myCoinQuota.remaining24h.toLocaleString()} left today
                        </div>
                        <div className="text-[11px] text-[#A89EC0]">
                          Used {myCoinQuota.used24h.toLocaleString()} / {myCoinQuota.dailyLimit.toLocaleString()}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {!myCoinQuota.unlimited && myCoinQuota.dailyLimit > 0 && (
                  <div className="h-2 rounded-full bg-[#09080D] overflow-hidden border border-white/10">
                    <div
                      className="h-full bg-gradient-to-r from-[#7C3AED] to-[#D4AF37] transition-all"
                      style={{
                        width: `${Math.min(100, Math.round((myCoinQuota.used24h / myCoinQuota.dailyLimit) * 100))}%`,
                      }}
                    />
                  </div>
                )}
              </section>

              {/* Give Everyone Coins (Broadcast Grant to ALL Members) */}
              {isAdminOrSuper && (
                <section className="p-5 rounded-2xl bg-gradient-to-r from-[#1A1038] via-[#150E2A] to-[#231810] border border-[#D4AF37]/40 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-[#F3CF65] flex items-center gap-2">
                        <Crown className="w-4 h-4 text-[#F3CF65]" />
                        Give Everyone Coins (Broadcast Treasury)
                      </h3>
                      <p className="text-xs text-[#C4B5FD]">
                        Credit Royal Coins to every active member account across the whole app at once.
                      </p>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      {[100000, 1000000, 10000000].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setBroadcastCoinsAmount(String(preset))}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#09080D] border border-[#D4AF37]/40 text-xs font-mono-num font-bold text-[#F3CF65] hover:bg-[#D4AF37]/15"
                        >
                          +{preset >= 1000000 ? `${preset / 1000000}M` : `${preset / 1000}K`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="number"
                      min={1000}
                      step={10000}
                      value={broadcastCoinsAmount}
                      onChange={(e) => setBroadcastCoinsAmount(e.target.value)}
                      placeholder="Coins per user"
                      className="sm:w-44 min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-[#D4AF37]/35 text-xs font-mono-num text-[#F3CF65]"
                    />
                    <input
                      type="text"
                      maxLength={80}
                      value={broadcastCoinsReason}
                      onChange={(e) => setBroadcastCoinsReason(e.target.value)}
                      placeholder="Reason shown in wallets..."
                      className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const amt = Math.round(Number(broadcastCoinsAmount) || 0);
                        if (amt <= 0) {
                          onNotify('Enter a positive coin amount to give everyone.');
                          return;
                        }
                        setPendingConfirm({
                          title: `Give Everyone +${amt.toLocaleString()} Coins?`,
                          message: `Every non-suspended user (${stats.totalUsers} total members) will immediately receive +${amt.toLocaleString()} Royal Coins.`,
                          confirmLabel: 'Distribute to Everyone',
                          onConfirm: async () => {
                            const res = await distributeCoinsAllApi({
                              delta: amt,
                              reason: broadcastCoinsReason.trim() || 'Owner Royal Gift to Everyone',
                            });
                            onNotify(`Sent +${res.totalDistributed.toLocaleString()} coins to ${res.count} members!`);
                            if (res.updatedUserIds.includes(actorId)) {
                              onUserUpdated({ ...user, coins: user.coins + amt });
                            }
                            loadDashboard(searchQuery);
                          },
                        });
                      }}
                      className="min-h-[42px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold whitespace-nowrap"
                    >
                      Give Everyone Coins
                    </button>
                  </div>
                </section>
              )}

              {/* Admin & Super Admin Broadcast Message to Everyone */}
              {(user.role === 'super_admin' || user.role === 'admin') && (
                <section className="p-5 rounded-2xl bg-gradient-to-r from-[#2D1357]/90 via-[#1E0E3B] to-[#3B170A]/80 border border-[#D4AF37]/40 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-bold text-[#F3CF65] flex items-center gap-2">
                        <Megaphone className="w-4 h-4" /> Send Message to Everyone
                      </h2>
                      <p className="text-xs text-[#E9D5FF]">
                        Delivers live to every online member and saves in Official Announcements for everyone else.
                      </p>
                    </div>
                    <label className="flex items-center gap-1.5 text-[11px] text-[#F3CF65] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={broadcastMsgPinned}
                        onChange={(e) => setBroadcastMsgPinned(e.target.checked)}
                        className="accent-[#D4AF37] w-3.5 h-3.5"
                      />
                      Pin at top
                    </label>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={80}
                      value={broadcastMsgTitle}
                      onChange={(e) => setBroadcastMsgTitle(e.target.value)}
                      placeholder="Title (e.g. Important Update)"
                      className="sm:w-56 min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                    />
                    <input
                      type="text"
                      maxLength={1000}
                      value={broadcastMsgText}
                      onChange={(e) => setBroadcastMsgText(e.target.value)}
                      placeholder="Write your message to all members..."
                      className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={sendingBroadcastMsg || !broadcastMsgText.trim()}
                      onClick={async () => {
                        setSendingBroadcastMsg(true);
                        try {
                          const res = await createAnnouncementApi({
                            title: broadcastMsgTitle.trim() || 'Official Announcement',
                            text: broadcastMsgText.trim(),
                            isPinned: broadcastMsgPinned,
                          });
                          setBroadcastMsgTitle('');
                          setBroadcastMsgText('');
                          onNotify(`Broadcast sent to all ${res.reachedUsers.toLocaleString()} members!`);
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'Unable to send broadcast.');
                        } finally {
                          setSendingBroadcastMsg(false);
                        }
                      }}
                      className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F59E0B] hover:brightness-110 text-[#09080D] text-xs font-bold whitespace-nowrap disabled:opacity-50"
                    >
                      {sendingBroadcastMsg ? 'Sending...' : 'Message Everyone'}
                    </button>
                  </div>
                </section>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Quick Coin Distribution Form */}
                <form
                  onSubmit={handleQuickDistributeCoins}
                  className={`${user.role === 'super_admin' ? 'lg:col-span-6' : 'lg:col-span-12'} p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-4`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                      <Coins className="w-4 h-4 text-[#F3CF65]" />
                      Distribute or Adjust Coins
                    </h3>
                    {user.role === 'super_admin' && (
                      <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#09080D] border border-white/10">
                        <button
                          type="button"
                          onClick={() => setQuickCoinExactMode(false)}
                          className={`min-h-[32px] px-2.5 rounded-md text-[11px] font-semibold ${
                            !quickCoinExactMode ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#A89EC0]'
                          }`}
                        >
                          Add / Deduct
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuickCoinExactMode(true)}
                          className={`min-h-[32px] px-2.5 rounded-md text-[11px] font-semibold ${
                            quickCoinExactMode ? 'bg-[#7C3AED] text-white' : 'text-[#A89EC0]'
                          }`}
                        >
                          Set Balance
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#B6ACC8] mb-1">Recipient @username or email</label>
                      <input
                        type="text"
                        required
                        value={quickCoinUser}
                        onChange={(e) => setQuickCoinUser(e.target.value)}
                        placeholder="@username"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#B6ACC8] mb-1">
                        {quickCoinExactMode
                          ? 'Target Exact Balance'
                          : isAdminOrSuper
                            ? 'Amount (+ to add, - to deduct)'
                            : `Amount (max ${myCoinQuota.maxPerTransfer.toLocaleString()})`}
                      </label>
                      <input
                        type="number"
                        required
                        value={quickCoinAmount}
                        onChange={(e) => setQuickCoinAmount(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-[#F3CF65] focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {(user.role === 'super_admin' || user.isOwner
                      ? [1000000, 100000000, 1000000000, 1000000000000]
                      : isAdminOrSuper
                        ? [100000, 500000, 1000000, 5000000]
                        : [50000, 100000, 250000, 500000]
                    ).map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setQuickCoinAmount(String(amt))}
                        className="min-h-[38px] px-3 rounded-lg bg-[#09080D] border border-white/10 hover:border-[#D4AF37]/60 text-xs font-mono-num font-semibold text-[#F3CF65]"
                      >
                        {quickCoinExactMode ? '' : '+'}
                        {amt >= 1_000_000_000_000
                          ? `${amt / 1_000_000_000_000}T`
                          : amt >= 1_000_000_000
                            ? `${amt / 1_000_000_000}B`
                            : amt >= 1_000_000
                              ? `${amt / 1_000_000}M`
                              : `${amt / 1_000}K`}
                      </button>
                    ))}
                    {isAdminOrSuper && !quickCoinExactMode && (
                      <button
                        type="button"
                        onClick={() => setQuickCoinAmount('-100000')}
                        className="min-h-[38px] px-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-xs font-mono-num font-semibold text-rose-200"
                      >
                        -100K
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={80}
                      value={quickCoinReason}
                      onChange={(e) => setQuickCoinReason(e.target.value)}
                      placeholder="Reason (e.g. Agency Host Weekly Bonus)"
                      className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                    />
                    <button
                      type="submit"
                      disabled={sendingQuickCoins}
                      className="min-h-[44px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold whitespace-nowrap disabled:opacity-50"
                    >
                      {sendingQuickCoins ? 'Processing...' : quickCoinExactMode ? 'Set Balance' : 'Send Coins'}
                    </button>
                  </div>
                </form>

                {/* Super Admin Role Quotas Policy */}
                {user.role === 'super_admin' && (
                  <form
                    onSubmit={handleSaveCoinPolicy}
                    className="lg:col-span-6 p-5 rounded-2xl bg-[#130F1F] border border-[#7C3AED]/30 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                        <Shield className="w-4 h-4 text-[#C4B5FD]" />
                        Super Admin Role Coin Limits
                      </h3>
                      <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-[#F3CF65] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={coinPolicy.agencyUsesOwnBalance}
                          onChange={(e) =>
                            setCoinPolicy((p) => ({ ...p, agencyUsesOwnBalance: e.target.checked }))
                          }
                          className="w-4 h-4 accent-[#D4AF37]"
                        />
                        Agency Pays From Own Wallet
                      </label>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] text-[#B6ACC8] mb-1">Admin Max / Action</label>
                        <input
                          type="number"
                          min={100000}
                          step={100000}
                          value={coinPolicy.adminMaxDelta}
                          onChange={(e) => setCoinPolicy((p) => ({ ...p, adminMaxDelta: Number(e.target.value) }))}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#B6ACC8] mb-1">BD Max / Grant</label>
                        <input
                          type="number"
                          min={10000}
                          step={50000}
                          value={coinPolicy.bdMaxPerTransfer}
                          onChange={(e) => setCoinPolicy((p) => ({ ...p, bdMaxPerTransfer: Number(e.target.value) }))}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#B6ACC8] mb-1">BD 24h Quota</label>
                        <input
                          type="number"
                          min={50000}
                          step={100000}
                          value={coinPolicy.bdDailyLimit}
                          onChange={(e) => setCoinPolicy((p) => ({ ...p, bdDailyLimit: Number(e.target.value) }))}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-[#F3CF65]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#B6ACC8] mb-1">Agency Max / Host</label>
                        <input
                          type="number"
                          min={10000}
                          step={50000}
                          value={coinPolicy.agencyMaxPerTransfer}
                          onChange={(e) =>
                            setCoinPolicy((p) => ({ ...p, agencyMaxPerTransfer: Number(e.target.value) }))
                          }
                          className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                        />
                      </div>
                      <div className="col-span-1 sm:col-span-2">
                        <label className="block text-[11px] text-[#B6ACC8] mb-1">Agency 24h Quota</label>
                        <input
                          type="number"
                          min={50000}
                          step={100000}
                          value={coinPolicy.agencyDailyLimit}
                          onChange={(e) => setCoinPolicy((p) => ({ ...p, agencyDailyLimit: Number(e.target.value) }))}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-[#F3CF65]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#B6ACC8] mb-1">Manager Max / Action</label>
                        <input
                          type="number"
                          min={100000}
                          step={100000}
                          value={coinPolicy.managerMaxDelta}
                          onChange={(e) => setCoinPolicy((p) => ({ ...p, managerMaxDelta: Number(e.target.value) }))}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[11px] text-[#B6ACC8] mb-1">Owner Approval Threshold</label>
                        <input
                          type="number"
                          min={50000}
                          step={100000}
                          value={coinPolicy.sensitiveApprovalThreshold}
                          onChange={(e) =>
                            setCoinPolicy((p) => ({ ...p, sensitiveApprovalThreshold: Number(e.target.value) }))
                          }
                          className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-[#D4AF37]/30 text-xs font-mono-num text-[#F3CF65]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingPolicy}
                      className="w-full min-h-[44px] rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      {savingPolicy ? 'Saving Coin Policy...' : 'Save Coin Limits & Quotas'}
                    </button>
                  </form>
                )}
              </div>

              {/* Global Coin Distribution Ledger */}
              <section className="p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">Coin Ledger</h3>
                    <p className="text-xs text-[#A89EC0]">
                      {isAdminOrSuper
                        ? 'Platform-wide coin mints, deductions, BD/Agency distributions, game payouts, and gifts.'
                        : 'Live coin ledger across your supervised network and rewards.'}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-[#09080D] border border-white/10 overflow-x-auto">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'treasury', label: 'Treasury' },
                          { id: 'hierarchy', label: 'BD & Agency' },
                          { id: 'games', label: 'Games' },
                          { id: 'gifts', label: 'Gifts' },
                          { id: 'rewards', label: 'Daily' },
                        ] as const
                      ).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setLedgerCategory(cat.id);
                            loadLedger(ledgerSearch, cat.id);
                          }}
                          className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                            ledgerCategory === cat.id ? 'bg-[#7C3AED] text-white' : 'text-[#A89EC0] hover:text-white'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        loadLedger(ledgerSearch, ledgerCategory);
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={ledgerSearch}
                        onChange={(e) => setLedgerSearch(e.target.value)}
                        placeholder="Search user or reason..."
                        className="min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                      />
                      <button
                        type="submit"
                        disabled={ledgerLoading}
                        className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold shrink-0"
                      >
                        {ledgerLoading ? '...' : 'Filter'}
                      </button>
                    </form>
                  </div>
                </div>

                {ledgerRows.length === 0 ? (
                  <p className="text-xs text-[#8E83A8] py-8 text-center">No coin ledger entries matched your filter.</p>
                ) : (
                  <div className="divide-y divide-white/5 max-h-[440px] overflow-y-auto">
                    {ledgerRows.map((entry) => (
                      <div
                        key={entry.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-[#B6ACC8]">
                            <span className="font-bold text-white">{entry.displayName}</span>
                            <span className="text-[#8E83A8]">@{entry.username}</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#C4B5FD] capitalize">{entry.category}</span>
                            {entry.actorName && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>By {entry.actorName}</span>
                              </>
                            )}
                          </div>
                          <div className="text-[11px] text-[#A89EC0] truncate">{entry.reason}</div>
                        </div>
                        <div className="text-right font-mono-num shrink-0">
                          <div className={entry.amount >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-300 font-bold'}>
                            {entry.amount >= 0 ? `+${entry.amount.toLocaleString()}` : entry.amount.toLocaleString()} coins
                          </div>
                          <div className="text-[10px] text-[#685F80]">
                            {new Date(entry.createdAt).toLocaleString()}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Tab 3: Full Hierarchy (BD -> Agencies -> Hosts) */}
          {subTab === 'agency' && (
            <div className="space-y-6">
              {/* Onboarding Forms */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {(isAdminOrSuper || user.role === 'bd') && (
                  <form
                    onSubmit={handleAssignBdAgency}
                    className="p-5 rounded-2xl bg-[#130F1F] border border-[#7C3AED]/30 space-y-3"
                  >
                    <div>
                      <h3 className="font-display text-base font-bold text-white">
                        {user.role === 'bd' ? 'Recruit Agency Under Your BD' : 'Assign Agency to BD Manager'}
                      </h3>
                      <p className="text-xs text-[#A89EC0]">
                        Promotes a Member to Agency (if needed) and links their roster under the supervising BD.
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      {isAdminOrSuper && (
                        <select
                          aria-label="Target BD Manager"
                          value={bdAssignTargetBdId}
                          onChange={(e) => setBdAssignTargetBdId(e.target.value)}
                          className="min-h-[44px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                        >
                          {bdList.length === 0 ? (
                            <option value="">No BD Managers yet</option>
                          ) : (
                            bdList.map((bd) => (
                              <option key={bd.id} value={bd.id}>
                                BD: {bd.displayName} (@{bd.username})
                              </option>
                            ))
                          )}
                        </select>
                      )}
                      <input
                        type="text"
                        value={bdAssignAgencyInput}
                        onChange={(e) => setBdAssignAgencyInput(e.target.value)}
                        placeholder="@username for Agency"
                        className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                      />
                      <button
                        type="submit"
                        disabled={isAdminOrSuper && bdList.length === 0}
                        className="min-h-[44px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold whitespace-nowrap disabled:opacity-40"
                      >
                        Link Agency
                      </button>
                    </div>
                  </form>
                )}

                <form
                  onSubmit={handleAssignAgencyHost}
                  className={`${isAdminOrSuper || user.role === 'bd' ? '' : 'lg:col-span-2'} p-5 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/25 space-y-3`}
                >
                  <div>
                    <h3 className="font-display text-base font-bold text-[#F3CF65]">
                      {user.role === 'agency' ? 'Add Host to Your Agency Roster' : 'Assign Host to Agency'}
                    </h3>
                    <p className="text-xs text-[#A89EC0]">
                      Total Hosts: <span className="font-mono-num text-white font-semibold">{hierarchyHosts.length}</span> · Roster Gifts:{' '}
                      <span className="font-mono-num text-[#F3CF65] font-semibold">
                        {hierarchyHosts.reduce((sum, h) => sum + h.giftsReceivedValue, 0).toLocaleString()}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    {user.role !== 'agency' && (
                      <select
                        aria-label="Target Agency"
                        value={selectedAgencyFilter !== 'all' ? selectedAgencyFilter : hostTargetAgencyId}
                        onChange={(e) => {
                          setHostTargetAgencyId(e.target.value);
                          setSelectedAgencyFilter(e.target.value);
                        }}
                        className="min-h-[44px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                      >
                        {agencyList.length === 0 ? (
                          <option value="">No Agencies available</option>
                        ) : (
                          agencyList.map((ag) => (
                            <option key={ag.id} value={ag.id}>
                              Agency: {ag.displayName} (@{ag.username})
                            </option>
                          ))
                        )}
                      </select>
                    )}
                    <input
                      type="text"
                      value={agencyUsernameInput}
                      onChange={(e) => setAgencyUsernameInput(e.target.value)}
                      placeholder="@username to assign as Host"
                      className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                    />
                    <button
                      type="submit"
                      disabled={user.role !== 'agency' && agencyList.length === 0}
                      className="min-h-[44px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-40"
                    >
                      <UserPlus className="w-4 h-4" />
                      Add Host
                    </button>
                  </div>
                </form>
              </div>

              {/* Interactive 3-Tier Tree */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Column 1: BD Managers (Super Admin / Admin / BD) */}
                {user.role !== 'agency' && (
                  <section className="lg:col-span-4 p-4 rounded-2xl bg-[#130F1F] border border-white/10 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-bold text-white flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-[#C4B5FD]" />
                        BD Managers ({bdList.length})
                      </h3>
                      {selectedBdFilter !== 'all' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBdFilter('all');
                            setSelectedAgencyFilter('all');
                          }}
                          className="text-[11px] text-[#F3CF65] hover:underline"
                        >
                          Show All
                        </button>
                      )}
                    </div>

                    {bdList.length === 0 ? (
                      <p className="text-xs text-[#8E83A8] py-6 text-center">
                        No BD Managers yet. Promote a user to BD in Users &amp; Roles.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-96 overflow-y-auto">
                        {bdList.map((bd) => {
                          const agCount = agencyList.filter((a) => a.bdId === bd.id).length;
                          const active = selectedBdFilter === bd.id;
                          return (
                            <div
                              key={bd.id}
                              onClick={() => {
                                setSelectedBdFilter(active ? 'all' : bd.id);
                                setSelectedAgencyFilter('all');
                              }}
                              className={`p-3 rounded-xl border cursor-pointer transition-colors ${
                                active ? 'bg-[#1D1533] border-[#7C3AED]' : 'bg-[#0B0912] border-white/10 hover:border-white/25'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-white truncate">{bd.displayName}</div>
                                  <div className="text-[11px] text-[#A89EC0] font-mono-num">
                                    @{bd.username} · {agCount} agencies · {bd.coins.toLocaleString()} coins
                                  </div>
                                </div>
                                {isAdminOrSuper && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setCoinTarget(bd);
                                      setCoinModalExactMode(false);
                                      setCoinDeltaInput('500000');
                                    }}
                                    className="min-h-[34px] px-2.5 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F3CF65] text-[11px] font-semibold shrink-0"
                                  >
                                    Coins
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* Column 2: Agencies */}
                {user.role !== 'agency' && (
                  <section className="lg:col-span-4 p-4 rounded-2xl bg-[#130F1F] border border-white/10 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-bold text-[#F3CF65]">
                        Agencies ({agencyList.filter((a) => selectedBdFilter === 'all' || a.bdId === selectedBdFilter).length})
                      </h3>
                      {selectedAgencyFilter !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setSelectedAgencyFilter('all')}
                          className="text-[11px] text-[#C4B5FD] hover:underline"
                        >
                          All Agencies
                        </button>
                      )}
                    </div>

                    {agencyList.filter((a) => selectedBdFilter === 'all' || a.bdId === selectedBdFilter).length === 0 ? (
                      <p className="text-xs text-[#8E83A8] py-6 text-center">No Agencies under this selection.</p>
                    ) : (
                      <div className="space-y-2 max-h-96 overflow-y-auto">
                        {agencyList
                          .filter((a) => selectedBdFilter === 'all' || a.bdId === selectedBdFilter)
                          .map((ag) => {
                            const hostCount = hierarchyHosts.filter((h) => h.agencyId === ag.id).length;
                            const bdOwner = bdList.find((b) => b.id === ag.bdId);
                            const active = selectedAgencyFilter === ag.id;
                            return (
                              <div
                                key={ag.id}
                                onClick={() => setSelectedAgencyFilter(active ? 'all' : ag.id)}
                                className={`p-3 rounded-xl border cursor-pointer transition-colors ${
                                  active ? 'bg-[#221A10] border-[#D4AF37]' : 'bg-[#0B0912] border-white/10 hover:border-white/25'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-white truncate">{ag.displayName}</div>
                                    <div className="text-[11px] text-[#A89EC0] font-mono-num">
                                      @{ag.username} · {hostCount} hosts · {ag.coins.toLocaleString()} coins
                                    </div>
                                    <div className="text-[10px] text-[#C4B5FD] mt-0.5">
                                      {bdOwner ? `BD: ${bdOwner.displayName}` : 'Unassigned BD'}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setCoinTarget(ag);
                                        setCoinModalExactMode(false);
                                        setCoinDeltaInput('250000');
                                      }}
                                      className="min-h-[34px] px-2.5 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F3CF65] text-[11px] font-semibold"
                                    >
                                      Coins
                                    </button>
                                    {ag.bdId && (isAdminOrSuper || ag.bdId === user.id) && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleUnlinkBdAgency(ag);
                                        }}
                                        className="min-h-[34px] px-2 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-200 text-[10px] font-semibold"
                                      >
                                        Unlink
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </section>
                )}

                {/* Column 3: Assigned Hosts (full width for Agency role) */}
                <section
                  className={`${user.role === 'agency' ? 'lg:col-span-12' : 'lg:col-span-4'} p-4 rounded-2xl bg-[#130F1F] border border-white/10 space-y-3`}
                >
                  <h3 className="font-display text-sm font-bold text-white">
                    Hosts (
                    {
                      hierarchyHosts.filter((h) => {
                        if (selectedAgencyFilter !== 'all') return h.agencyId === selectedAgencyFilter;
                        if (selectedBdFilter !== 'all') {
                          const ag = agencyList.find((a) => a.id === h.agencyId);
                          return h.bdId === selectedBdFilter || ag?.bdId === selectedBdFilter;
                        }
                        return true;
                      }).length
                    }
                    )
                  </h3>

                  {(() => {
                    const visibleHosts = hierarchyHosts.filter((h) => {
                      if (selectedAgencyFilter !== 'all') return h.agencyId === selectedAgencyFilter;
                      if (selectedBdFilter !== 'all') {
                        const ag = agencyList.find((a) => a.id === h.agencyId);
                        return h.bdId === selectedBdFilter || ag?.bdId === selectedBdFilter;
                      }
                      return true;
                    });
                    if (visibleHosts.length === 0) {
                      return (
                        <p className="text-xs text-[#8E83A8] py-6 text-center">
                          No hosts assigned yet. Enter a member&apos;s @username above to recruit them.
                        </p>
                      );
                    }
                    return (
                      <div className={`grid grid-cols-1 ${user.role === 'agency' ? 'md:grid-cols-2' : ''} gap-2.5 max-h-96 overflow-y-auto`}>
                        {visibleHosts.map((host) => {
                          const agName = agencyList.find((a) => a.id === host.agencyId)?.displayName;
                          return (
                            <div
                              key={host.id}
                              className="p-3 rounded-xl bg-[#0B0912] border border-white/10 flex items-center justify-between gap-2.5"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <img
                                  src={host.avatarUrl || AVATAR_OPTIONS[0].url}
                                  alt={host.displayName}
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-10 rounded-xl object-cover border border-[#7C3AED]/40 shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-white truncate">{host.displayName}</div>
                                  <div className="text-[11px] text-[#A89EC0] truncate">
                                    @{host.username}
                                    {agName ? ` · ${agName}` : ''}
                                  </div>
                                  <div className="text-[11px] font-mono-num text-[#F3CF65]">
                                    {host.giftsReceivedValue.toLocaleString()} gifts · {host.coins.toLocaleString()} coins
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCoinTarget(host);
                                    setCoinModalExactMode(false);
                                    setCoinDeltaInput(user.role === 'agency' ? '100000' : '250000');
                                    setCoinReasonInput(`${ROLE_LABELS[user.role]} Host Reward`);
                                  }}
                                  className="min-h-[38px] px-2.5 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F3CF65] text-[11px] font-semibold"
                                >
                                  Coins
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveAgencyHost(host)}
                                  className="min-h-[38px] px-2.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-200 text-[11px] font-semibold hover:bg-rose-900/60"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </section>
              </div>
            </div>
          )}

          {/* Tab 3: Rooms, 30-Seat Control & Room Entry Restrictions */}
          {subTab === 'rooms' && (isOwner || hasPerm('manage_rooms') || hasPerm('manage_room_entry')) && (
            <section className="p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-white">Room, 30-Seat &amp; Entry Policy Control</h2>
                  <p className="text-xs text-[#A89EC0]">
                    Resize rooms up to 30 mic seats, enforce VIP / membership / frame entry rules, or close rooms safely.
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                {rooms.map((room) => {
                  const draft = roomPolicyDrafts[room.id] || room.entryPolicy || { mode: 'open', minMembershipLevel: 'vip', allowedUserIds: [] };
                  const meta = roomMetaDrafts[room.id] || {
                    name: room.name,
                    roomNumber: room.roomNumber || '',
                    topic: room.topic,
                    themeId: room.themeId || 'velvet_magenta',
                  };
                  return (
                    <div
                      key={room.id}
                      className="p-4 rounded-xl bg-[#0B0912] border border-white/10 space-y-3"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <Radio className="w-4 h-4 text-[#D4AF37] shrink-0" />
                            <span className="text-sm font-bold text-white truncate">{room.name}</span>
                            <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono-num text-[#F3CF65]">
                              ID:{room.roomNumber || room.id.replace(/^lounge-/, '').slice(0, 8)}
                            </span>
                            <span className="text-[11px] font-medium text-[#C4B5FD] whitespace-nowrap">
                              · {room.category}
                            </span>
                            {draft.mode !== 'open' && (
                              <span className="px-2 py-0.5 rounded bg-[#D4AF37]/20 text-[#F3CF65] text-[10px] font-bold uppercase">
                                {draft.mode.replace('_', ' ')}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#A89EC0] flex flex-wrap items-center gap-2">
                            <span>Host: {room.hostName}</span>
                            <span>·</span>
                            <span className="font-mono-num">{room.memberCount} online</span>
                            <span>·</span>
                            <span className="font-mono-num text-[#F3CF65]">{room.maxSeats} seats</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {[8, 16, 24, 30].map((cnt) => (
                            <button
                              key={cnt}
                              type="button"
                              onClick={() => handleResizeRoom(room, cnt)}
                              className={`min-h-[38px] px-3 rounded-lg text-xs font-mono-num font-bold border transition-colors ${
                                room.maxSeats === cnt
                                  ? 'bg-[#D4AF37] border-[#F3CF65] text-[#09080D]'
                                  : 'bg-[#130F1F] border-white/10 text-[#B6ACC8] hover:text-white'
                              }`}
                            >
                              {cnt} Seats
                            </button>
                          ))}

                          <button
                            type="button"
                            onClick={() => onJoinRoom(room)}
                            className="min-h-[38px] px-3.5 rounded-lg bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-semibold"
                          >
                            Enter
                          </button>

                          {(user.role === 'super_admin' || user.role === 'admin' || user.role === 'manager') && (
                            <button
                              type="button"
                              onClick={() => handleDeleteRoom(room)}
                              aria-label={`Delete ${room.name}`}
                              className="min-h-[38px] px-3 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-200 hover:bg-rose-900/70 inline-flex items-center gap-1 text-xs font-semibold"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Close
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Room Name, Numeric ID, Theme & Gallery Wallpaper Control */}
                      <div className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                        <input
                          type="text"
                          value={meta.name}
                          onChange={(e) =>
                            setRoomMetaDrafts((prev) => ({
                              ...prev,
                              [room.id]: { ...meta, name: e.target.value },
                            }))
                          }
                          placeholder="Room Name"
                          className="min-h-[38px] px-2.5 rounded-lg bg-[#130F1F] border border-white/15 text-xs text-white"
                        />
                        <input
                          type="text"
                          maxLength={24}
                          value={meta.roomNumber}
                          onChange={(e) =>
                            setRoomMetaDrafts((prev) => ({
                              ...prev,
                              [room.id]: {
                                ...meta,
                                roomNumber: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24),
                              },
                            }))
                          }
                          placeholder="Room ID (e.g. RoyalVIP_01)"
                          className="min-h-[38px] px-2.5 rounded-lg bg-[#130F1F] border border-[#D4AF37]/30 text-xs font-mono-num text-[#F3CF65]"
                        />
                        <select
                          value={meta.themeId}
                          onChange={(e) =>
                            setRoomMetaDrafts((prev) => ({
                              ...prev,
                              [room.id]: { ...meta, themeId: e.target.value },
                            }))
                          }
                          className="min-h-[38px] px-2.5 rounded-lg bg-[#130F1F] border border-white/15 text-xs text-white"
                        >
                          {DECORATION_CATALOG.filter((d) => d.category === 'room_bg').map((th) => (
                            <option key={th.id} value={th.id}>
                              Theme: {th.name}
                            </option>
                          ))}
                        </select>
                        <div className="flex gap-1.5">
                          <label className="flex-1 min-h-[38px] px-2.5 rounded-lg bg-[#7C3AED]/30 hover:bg-[#7C3AED]/50 border border-[#7C3AED]/50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer">
                            <ImagePlus className="w-3.5 h-3.5" />
                            {uploadingRoomBgId === room.id ? 'Uploading...' : 'Wallpaper'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                setUploadingRoomBgId(room.id);
                                try {
                                  await uploadRoomThemeApi(room.id, file);
                                  onNotify(`Updated gallery wallpaper for "${room.name}"!`);
                                  loadDashboard(searchQuery);
                                  onRoomsChanged();
                                } catch (err) {
                                  onNotify(err instanceof Error ? err.message : 'Unable to upload wallpaper.');
                                } finally {
                                  setUploadingRoomBgId(null);
                                }
                              }}
                            />
                          </label>
                          {room.customBgUrl && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await updateRoomControlApi(room.id, { customBgUrl: null });
                                  onNotify(`Cleared custom photo for "${room.name}".`);
                                  loadDashboard(searchQuery);
                                  onRoomsChanged();
                                } catch (err) {
                                  onNotify(err instanceof Error ? err.message : 'Unable to clear wallpaper.');
                                }
                              }}
                              className="min-h-[38px] px-2.5 rounded-lg bg-rose-950/60 text-rose-200 text-[11px] font-semibold"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await updateRoomControlApi(room.id, {
                                name: meta.name.trim(),
                                roomNumber: meta.roomNumber.trim(),
                                topic: meta.topic.trim(),
                                themeId: meta.themeId,
                              });
                              onNotify(`Saved Name, ID & Theme for "${meta.name}"!`);
                              loadDashboard(searchQuery);
                              onRoomsChanged();
                            } catch (err) {
                              onNotify(err instanceof Error ? err.message : 'Unable to save room details.');
                            }
                          }}
                          className="min-h-[38px] px-3 rounded-lg bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-1"
                        >
                          <Save className="w-3.5 h-3.5" /> Save Room Info
                        </button>
                      </div>

                      {/* Room Entry Restrictions Controls */}
                      <div className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                        <select
                          value={draft.mode}
                          onChange={(e) =>
                            setRoomPolicyDrafts((prev) => ({
                              ...prev,
                              [room.id]: { ...draft, mode: e.target.value as RoomEntryPolicy['mode'] },
                            }))
                          }
                          className="min-h-[38px] px-2.5 rounded-lg bg-[#130F1F] border border-white/15 text-xs text-white"
                        >
                          <option value="open">Entry: Open to All</option>
                          <option value="vip_only">Entry: VIP / SVIP Only</option>
                          <option value="min_level">Entry: Min Membership Tier</option>
                          <option value="frame_required">Entry: Frame Required</option>
                          <option value="whitelist_only">Entry: Whitelist Only</option>
                        </select>

                        {draft.mode === 'min_level' && (
                          <select
                            value={draft.minMembershipLevel || 'vip'}
                            onChange={(e) =>
                              setRoomPolicyDrafts((prev) => ({
                                ...prev,
                                [room.id]: { ...draft, minMembershipLevel: e.target.value as MembershipLevel },
                              }))
                            }
                            className="min-h-[38px] px-2.5 rounded-lg bg-[#130F1F] border border-white/15 text-xs text-white"
                          >
                            {Object.entries(MEMBERSHIP_LEVEL_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                Level: {lbl}+
                              </option>
                            ))}
                          </select>
                        )}

                        {draft.mode === 'frame_required' && (
                          <select
                            value={draft.requiredFrameId || customFrames[0]?.id || ''}
                            onChange={(e) =>
                              setRoomPolicyDrafts((prev) => ({
                                ...prev,
                                [room.id]: { ...draft, requiredFrameId: e.target.value },
                              }))
                            }
                            className="min-h-[38px] px-2.5 rounded-lg bg-[#130F1F] border border-white/15 text-xs text-white"
                          >
                            {customFrames.map((fr) => (
                              <option key={fr.id} value={fr.id}>
                                Require: {fr.name}
                              </option>
                            ))}
                          </select>
                        )}

                        {draft.mode === 'whitelist_only' && (
                          <input
                            type="text"
                            value={(draft.allowedUserIds || []).join(', ')}
                            onChange={(e) =>
                              setRoomPolicyDrafts((prev) => ({
                                ...prev,
                                [room.id]: {
                                  ...draft,
                                  allowedUserIds: e.target.value
                                    .split(',')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                },
                              }))
                            }
                            placeholder="Usernames or IDs (comma separated)"
                            className="min-h-[38px] px-2.5 rounded-lg bg-[#130F1F] border border-white/15 text-xs text-white"
                          />
                        )}

                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await updateRoomPolicyApi(room.id, { entryPolicy: draft });
                              onNotify(`Saved entry rule (${draft.mode}) for "${room.name}".`);
                              onRoomsChanged();
                            } catch (err) {
                              onNotify(err instanceof Error ? err.message : 'Unable to save entry rule.');
                            }
                          }}
                          className="min-h-[38px] px-3 rounded-lg bg-[#D4AF37]/20 hover:bg-[#D4AF37]/35 border border-[#D4AF37]/45 text-[#F3CF65] text-xs font-bold inline-flex items-center justify-center gap-1"
                        >
                          <Save className="w-3.5 h-3.5" /> Save Entry Rule
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Tab 4: Fruit Wheel Settings, Daily Rewards & Betting History */}
          {subTab === 'fruitwheel' && isAdminOrSuper && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Fruit Wheel Game Settings */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSavingFw(true);
                    try {
                      const res = await updateFruitWheelSettingsApi(fwSettings);
                      setFwSettings(res.settings);
                      onNotify('Fruit Wheel game settings saved!');
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Unable to save game settings.');
                    } finally {
                      setSavingFw(false);
                    }
                  }}
                  className="lg:col-span-7 p-5 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/25 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Dices className="w-5 h-5 text-[#F3CF65]" />
                      <h2 className="font-display text-lg font-bold text-[#F3CF65]">Fruit Wheel Settings</h2>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={fwSettings.enabled}
                        onChange={(e) => setFwSettings((s) => ({ ...s, enabled: e.target.checked }))}
                        className="w-4 h-4 accent-[#D4AF37]"
                      />
                      Game Enabled
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#B6ACC8] mb-1">Watermelon Mult (x)</label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={fwSettings.watermelonMultiplier}
                        onChange={(e) => setFwSettings((s) => ({ ...s, watermelonMultiplier: Number(e.target.value) }))}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#B6ACC8] mb-1">777 Jackpot Mult (x)</label>
                      <input
                        type="number"
                        min={2}
                        max={50}
                        value={fwSettings.sevenMultiplier}
                        onChange={(e) => setFwSettings((s) => ({ ...s, sevenMultiplier: Number(e.target.value) }))}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#B6ACC8] mb-1">Plum Mult (x)</label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={fwSettings.plumMultiplier}
                        onChange={(e) => setFwSettings((s) => ({ ...s, plumMultiplier: Number(e.target.value) }))}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#B6ACC8] mb-1">Watermelon Weight</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={fwSettings.watermelonWeight}
                        onChange={(e) => setFwSettings((s) => ({ ...s, watermelonWeight: Number(e.target.value) }))}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#B6ACC8] mb-1">777 Weight</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={fwSettings.sevenWeight}
                        onChange={(e) => setFwSettings((s) => ({ ...s, sevenWeight: Number(e.target.value) }))}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#B6ACC8] mb-1">Plum Weight</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={fwSettings.plumWeight}
                        onChange={(e) => setFwSettings((s) => ({ ...s, plumWeight: Number(e.target.value) }))}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#B6ACC8] mb-1">Min Total Bet</label>
                      <input
                        type="number"
                        min={1000}
                        step={1000}
                        value={fwSettings.minBet}
                        onChange={(e) => setFwSettings((s) => ({ ...s, minBet: Number(e.target.value) }))}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-2">
                      <label className="block text-[11px] text-[#B6ACC8] mb-1">Max Total Bet</label>
                      <input
                        type="number"
                        min={10000}
                        step={10000}
                        value={fwSettings.maxBet}
                        onChange={(e) => setFwSettings((s) => ({ ...s, maxBet: Number(e.target.value) }))}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingFw}
                    className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {savingFw ? 'Saving Settings...' : 'Save Fruit Wheel Settings'}
                  </button>
                </form>

                {/* Daily Rewards Control */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSavingDaily(true);
                    try {
                      const res = await updateDailyRewardsApi(dailySettings);
                      setDailySettings(res.dailyReward);
                      onNotify('Daily reward configuration updated!');
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Unable to save daily reward settings.');
                    } finally {
                      setSavingDaily(false);
                    }
                  }}
                  className="lg:col-span-5 p-5 rounded-2xl bg-[#130F1F] border border-[#7C3AED]/30 space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-[#C4B5FD]" />
                        <h2 className="font-display text-lg font-bold text-white">Daily Rewards Control</h2>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={dailySettings.enabled}
                          onChange={(e) => setDailySettings((d) => ({ ...d, enabled: e.target.checked }))}
                          className="w-4 h-4 accent-[#7C3AED]"
                        />
                        Enabled
                      </label>
                    </div>

                    <div>
                      <label className="block text-xs text-[#B6ACC8] mb-1">Daily Bonus Amount (Coins)</label>
                      <input
                        type="number"
                        min={0}
                        max={100000000}
                        step={10000}
                        value={dailySettings.amount}
                        onChange={(e) => setDailySettings((d) => ({ ...d, amount: Number(e.target.value) }))}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-sm font-mono-num text-[#F3CF65]"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {[100000, 500000, 1000000].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setDailySettings((d) => ({ ...d, amount: preset }))}
                          className="min-h-[38px] rounded-xl bg-[#09080D] border border-white/10 text-xs font-mono-num font-bold text-[#C4B5FD] hover:border-[#D4AF37]"
                        >
                          {preset >= 1000000 ? '1M' : `${preset / 1000}K`}
                        </button>
                      ))}
                    </div>

                    <div className="p-3 rounded-xl bg-[#0B0912] border border-white/10 grid grid-cols-3 gap-2 text-center">
                      <div>
                        <div className="text-[10px] text-[#A89EC0]">Total Spins</div>
                        <div className="font-mono-num text-sm font-bold text-white">{fwStats.totalSpins}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#A89EC0]">Wagered</div>
                        <div className="font-mono-num text-sm font-bold text-[#F3CF65]">
                          {fwStats.totalWagered.toLocaleString()}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#A89EC0]">Paid Out</div>
                        <div className="font-mono-num text-sm font-bold text-emerald-400">
                          {fwStats.totalPaidOut.toLocaleString()}
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingDaily}
                    className="w-full min-h-[44px] rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {savingDaily ? 'Saving...' : 'Save Daily Reward Config'}
                  </button>
                </form>
              </div>

              {/* Betting History Table */}
              <section className="p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-bold text-white">Fruit Wheel Betting History</h2>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      loadFruitWheelAdmin(fwSearch);
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={fwSearch}
                      onChange={(e) => setFwSearch(e.target.value)}
                      placeholder="Filter by username..."
                      className="min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] px-4 rounded-xl bg-[#7C3AED] text-white text-xs font-semibold"
                    >
                      Filter
                    </button>
                  </form>
                </div>

                {fwBets.length === 0 ? (
                  <p className="text-xs text-[#8E83A8] py-6 text-center">No Fruit Wheel spins recorded yet.</p>
                ) : (
                  <div className="divide-y divide-white/5 max-h-96 overflow-y-auto">
                    {fwBets.map((bet) => (
                      <div
                        key={bet.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num text-[#F3CF65] font-bold">#{bet.roundNumber}</span>
                            <span className="font-bold text-white">{bet.displayName}</span>
                            <span className="text-[#8E83A8]">@{bet.username}</span>
                            <span className="px-2 py-0.5 rounded bg-[#7C3AED]/25 text-[#F3CF65] font-bold uppercase text-[10px]">
                              {bet.winningSymbol} (x{bet.multiplier})
                            </span>
                          </div>
                          <div className="text-[11px] text-[#B6ACC8] font-mono-num mt-0.5">
                            W: {bet.betWatermelon.toLocaleString()} · 777: {bet.betSeven.toLocaleString()} · Plum:{' '}
                            {bet.betPlum.toLocaleString()}
                          </div>
                        </div>
                        <div className="text-right font-mono-num shrink-0">
                          <div className={bet.payout > 0 ? 'text-emerald-400 font-bold' : 'text-rose-300'}>
                            {bet.payout > 0
                              ? `Won +${bet.payout.toLocaleString()}`
                              : `Lost -${bet.totalBet.toLocaleString()}`}
                          </div>
                          <div className="text-[10px] text-[#685F80]">
                            {new Date(bet.createdAt).toLocaleString()}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Tab 5: Daily Rewards Control */}
          {subTab === 'dailyrewards' && isAdminOrSuper && (
            <div className="max-w-xl">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingDaily(true);
                  try {
                    const res = await updateDailyRewardsApi(dailySettings);
                    setDailySettings(res.dailyReward);
                    onNotify('Daily reward configuration updated!');
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Unable to save daily reward settings.');
                  } finally {
                    setSavingDaily(false);
                  }
                }}
                className="p-5 rounded-2xl bg-[#130F1F] border border-[#7C3AED]/30 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-[#C4B5FD]" />
                      <h3 className="font-display text-base font-bold text-white">Daily Rewards Control</h3>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dailySettings.enabled}
                        onChange={(e) => setDailySettings((d) => ({ ...d, enabled: e.target.checked }))}
                        className="w-4 h-4 accent-[#7C3AED]"
                      />
                      Enabled
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs text-[#B6ACC8] mb-1">Daily Bonus Amount (Coins)</label>
                    <input
                      type="number"
                      min={0}
                      max={100000000}
                      step={10000}
                      value={dailySettings.amount}
                      onChange={(e) => setDailySettings((d) => ({ ...d, amount: Number(e.target.value) }))}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-sm font-mono-num text-[#F3CF65]"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {[100000, 500000, 1000000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDailySettings((d) => ({ ...d, amount: preset }))}
                        className="min-h-[38px] rounded-xl bg-[#09080D] border border-white/10 text-xs font-mono-num font-bold text-[#C4B5FD] hover:border-[#D4AF37]"
                      >
                        {preset >= 1000000 ? '1M' : `${preset / 1000}K`}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingDaily}
                  className="w-full min-h-[44px] rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {savingDaily ? 'Saving...' : 'Save Daily Reward Config'}
                </button>
              </form>
            </div>
          )}

          {/* Tab 6: Audit Log */}
          {subTab === 'audit' && (isOwner || hasPerm('view_reports')) && (
            <section className="p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-3">
              <h2 className="font-display text-lg font-bold text-white">Control Audit Log</h2>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-[#8E83A8] py-6 text-center">No administrative actions logged yet.</p>
              ) : (
                <div className="divide-y divide-white/5 max-h-96 overflow-y-auto">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                      <div>
                        <span className="font-bold text-[#F3CF65]">{log.actorName}</span>
                        <span className="text-[#A89EC0]"> · {log.action} · </span>
                        <span className="font-semibold text-white">{log.targetName}</span>
                        <div className="text-[11px] text-[#B6ACC8]">{log.detail}</div>
                      </div>
                      <span className="text-[11px] font-mono-num text-[#685F80] shrink-0">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
          {/* Play Store & Android TWA Release Tab */}
          {subTab === 'playstore' && isAdminOrSuper && (
            <section className="p-5 sm:p-6 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/30 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F3CF65] flex items-center gap-2">
                    <Smartphone className="w-5 h-5" />
                    Google Play Store Release &amp; TWA Setup
                  </h2>
                  <p className="text-xs text-[#A89EC0] mt-0.5">
                    ROYAL JUTT is PWA &amp; Trusted Web Activity ready. Publish live on HTTPS first, then build your signed Android App Bundle (.aab) for Google Play Console.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTwaManifest}
                  className="min-h-[44px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold whitespace-nowrap"
                >
                  Download twa-manifest.json
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <a
                  href="/manifest.json"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3.5 rounded-xl bg-[#09080D] border border-emerald-500/30 hover:border-emerald-400 transition-colors"
                >
                  <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Web App Manifest &amp; SW
                  </div>
                  <div className="text-[11px] text-[#A89EC0] mt-1 font-mono-num truncate">
                    /manifest.json
                  </div>
                </a>
                <a
                  href="/.well-known/assetlinks.json"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3.5 rounded-xl bg-[#09080D] border border-[#D4AF37]/30 hover:border-[#D4AF37] transition-colors"
                >
                  <div className="text-xs font-bold text-[#F3CF65] flex items-center gap-1.5">
                    <Shield className="w-4 h-4" /> Digital Asset Links
                  </div>
                  <div className="text-[11px] text-[#A89EC0] mt-1 font-mono-num truncate">
                    /.well-known/assetlinks.json
                  </div>
                </a>
                <a
                  href="/privacy-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3.5 rounded-xl bg-[#09080D] border border-[#7C3AED]/35 hover:border-[#C4B5FD] transition-colors"
                >
                  <div className="text-xs font-bold text-[#C4B5FD] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Play Console Privacy Policy
                  </div>
                  <div className="text-[11px] text-[#A89EC0] mt-1 font-mono-num truncate">
                    /privacy-policy
                  </div>
                </a>
              </div>

              <form onSubmit={handleSavePlayStore} className="space-y-4 p-4 rounded-xl bg-[#09080D] border border-white/10">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#B6ACC8] mb-1">Android Package ID</label>
                    <input
                      type="text"
                      required
                      value={psPackageName}
                      onChange={(e) => setPsPackageName(e.target.value)}
                      placeholder="com.royaljutt.app"
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#130F1F] border border-white/15 text-xs font-mono-num text-white focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#B6ACC8] mb-1">Version Name</label>
                    <input
                      type="text"
                      required
                      value={psVersionName}
                      onChange={(e) => setPsVersionName(e.target.value)}
                      placeholder="1.0.0"
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#130F1F] border border-white/15 text-xs font-mono-num text-white focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#B6ACC8] mb-1">Version Code</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={psVersionCode}
                      onChange={(e) => setPsVersionCode(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#130F1F] border border-white/15 text-xs font-mono-num text-white focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#B6ACC8] mb-1">Support Email</label>
                    <input
                      type="email"
                      required
                      value={psSupportEmail}
                      onChange={(e) => setPsSupportEmail(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#130F1F] border border-white/15 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-[#B6ACC8] mb-1">
                    Google Play App Signing SHA-256 Fingerprint(s) (one per line — removes Chrome URL bar in TWA)
                  </label>
                  <textarea
                    rows={3}
                    value={psFingerprintsText}
                    onChange={(e) => setPsFingerprintsText(e.target.value)}
                    placeholder="AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99"
                    className="w-full p-3 rounded-xl bg-[#130F1F] border border-white/15 text-xs font-mono-num text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] text-[#A89EC0]">
                    Paste SHA-256 from Play Console → Setup → App signing after uploading your first .aab.
                  </span>
                  <button
                    type="submit"
                    disabled={savingPs}
                    className="min-h-[42px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {savingPs ? 'Saving...' : 'Save Asset Links Config'}
                  </button>
                </div>
              </form>

              <div className="p-4 rounded-xl bg-[#09080D] border border-white/10 space-y-3 text-xs text-[#D6CEE8]">
                <div className="font-bold text-[#F3CF65]">Play Store Storefront Assets &amp; Listing</div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href="/playstore/app-icon-512x512.png"
                    download="royal-jutt-icon-512x512.png"
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#130F1F] border border-[#D4AF37]/40 hover:border-[#D4AF37] text-[#F3CF65] text-xs font-semibold inline-flex items-center"
                  >
                    Download Icon (512×512 PNG)
                  </a>
                  <a
                    href="/playstore/feature-graphic-1024x500.png"
                    download="royal-jutt-feature-1024x500.png"
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#130F1F] border border-[#D4AF37]/40 hover:border-[#D4AF37] text-[#F3CF65] text-xs font-semibold inline-flex items-center"
                  >
                    Download Feature Graphic (1024×500 PNG)
                  </a>
                  <a
                    href="/playstore/screenshot-1-voice-rooms.png"
                    download="royal-jutt-screenshot-1-voice-rooms.png"
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#130F1F] border border-white/15 hover:border-[#D4AF37] text-[#E9E4F5] text-xs font-semibold inline-flex items-center"
                  >
                    Screenshot 1: Voice Rooms (1080×1920)
                  </a>
                  <a
                    href="/playstore/screenshot-2-hd-games.png"
                    download="royal-jutt-screenshot-2-hd-games.png"
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#130F1F] border border-white/15 hover:border-[#D4AF37] text-[#E9E4F5] text-xs font-semibold inline-flex items-center"
                  >
                    Screenshot 2: HD Games (1080×1920)
                  </a>
                  <a
                    href="/playstore/screenshot-3-jackpot-slot.png"
                    download="royal-jutt-screenshot-3-jackpot-slot.png"
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#130F1F] border border-white/15 hover:border-[#D4AF37] text-[#E9E4F5] text-xs font-semibold inline-flex items-center"
                  >
                    Screenshot 3: Jackpot Slot (1080×1920)
                  </a>
                </div>
                <div className="text-[11px] text-[#B6ACC8] space-y-1">
                  <div>
                    <strong className="text-white">Short Description:</strong> Live 30-seat voice chat rooms, synced music &amp; HD multiplayer games.
                  </div>
                  <div>
                    <strong className="text-white">Age Rating &amp; Virtual Coins:</strong> 18+ Verified · 100% virtual entertainment coins (no real-money gambling or cash withdrawal).
                  </div>
                </div>
                <div className="font-bold text-[#F3CF65] pt-1">Build Signed .apk (Direct Phone Install) &amp; .aab (Play Store)</div>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-[#B6ACC8]">
                  <li>Publish this app live on HTTPS once you approve the final version.</li>
                  <li>Run <code className="text-[#F3CF65]">bash scripts/build-playstore-aab.sh https://YOUR-DOMAIN</code> locally (requires JDK 17 + Android SDK), OR push to GitHub and run the <strong className="text-white">Build Signed Android APK &amp; AAB</strong> GitHub Actions workflow.</li>
                  <li>Install <code className="text-white">app-release-signed.apk</code> directly on your Vivo Android phone to test, or upload <code className="text-white">app-release-bundle.aab</code> to Google Play Console and paste the App Signing SHA-256 fingerprint above.</li>
                </ol>
              </div>
            </section>
          )}
        </>
      )}

      {/* Coin Treasury Adjustment Modal */}
      {coinTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#120F1D] border border-[#D4AF37]/30 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#F3CF65]">
                  Coins · {coinTarget.displayName}
                </h3>
                <p className="text-[11px] font-mono-num text-[#A89EC0]">
                  Current wallet: {coinTarget.coins.toLocaleString()} coins
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCoinTarget(null);
                  setCoinModalExactMode(false);
                }}
                className="min-h-[36px] px-2 text-xs text-[#A89EC0] hover:text-white"
              >
                Close
              </button>
            </div>

            {user.role === 'super_admin' && (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#09080D] border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setCoinModalExactMode(false);
                    setCoinDeltaInput('100000');
                  }}
                  className={`min-h-[36px] rounded-lg text-xs font-semibold ${
                    !coinModalExactMode ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#A89EC0]'
                  }`}
                >
                  Add / Deduct (+/-)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCoinModalExactMode(true);
                    setCoinDeltaInput(String(coinTarget.coins));
                  }}
                  className={`min-h-[36px] rounded-lg text-xs font-semibold ${
                    coinModalExactMode ? 'bg-[#7C3AED] text-white' : 'text-[#A89EC0]'
                  }`}
                >
                  Set Exact Balance
                </button>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              {(isAdminOrSuper ? ['100000', '500000', '1000000'] : ['50000', '100000', '250000']).map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setCoinDeltaInput(amt)}
                  className="min-h-[40px] rounded-xl bg-[#09080D] border border-[#D4AF37]/30 text-xs font-mono-num font-bold text-[#F3CF65] hover:bg-[#D4AF37]/15"
                >
                  {coinModalExactMode ? '' : '+'}{Number(amt).toLocaleString()}
                </button>
              ))}
            </div>

            <form onSubmit={handleApplyCoins} className="space-y-3">
              <div>
                <label className="block text-xs text-[#B6ACC8] mb-1">
                  {coinModalExactMode
                    ? 'Exact Wallet Balance'
                    : myCoinQuota.unlimited
                      ? `Amount (max ±${myCoinQuota.maxPerTransfer.toLocaleString()})`
                      : `Amount (max +${myCoinQuota.maxPerTransfer.toLocaleString()} · remaining 24h: ${myCoinQuota.remaining24h.toLocaleString()})`}
                </label>
                <input
                  type="number"
                  required
                  value={coinDeltaInput}
                  onChange={(e) => setCoinDeltaInput(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-sm font-mono-num text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B6ACC8] mb-1">Reason</label>
                <input
                  type="text"
                  maxLength={80}
                  value={coinReasonInput}
                  onChange={(e) => setCoinReasonInput(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] font-bold text-sm"
              >
                {coinModalExactMode ? 'Set Exact Balance' : 'Apply Coin Adjustment'}
              </button>
            </form>
          </div>
        </div>
      )}

      <ConfirmActionModal pending={pendingConfirm} onClose={() => setPendingConfirm(null)} />
    </div>
  );
};
