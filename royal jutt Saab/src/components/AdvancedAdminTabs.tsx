import React, { useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Coins,
  Crown,
  ImagePlus,
  KeyRound,
  Lock,
  Package,
  Plus,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  actOnPrivilegeGrantApi,
  assignUserPrivilegeApi,
  createCoinPackageApi,
  createCustomFrameApi,
  createCustomRoleApi,
  deleteCustomFrameApi,
  deleteCustomRoleApi,
  equipUserFrameApi,
  fetchControlDashboard,
  reviewCoinRequestApi,
  sellCoinPackageApi,
  toggleCoinPackageApi,
  updateCustomFrameApi,
  updateStaffConfigApi,
  uploadCustomFrameMediaApi,
  type ControlFinancialReport,
} from '../services/api';
import { AvatarWithFrame } from './AvatarWithFrame';
import {
  ALL_STAFF_PERMISSIONS,
  AVATAR_OPTIONS,
  MEMBERSHIP_LEVEL_LABELS,
  ROLE_LABELS,
  type CoinAdjustmentRequest,
  type CoinPackageItem,
  type CoinSaleRecord,
  type CustomFrameDefinition,
  type CustomRoleDefinition,
  type MembershipLevel,
  type PublicUser,
  type RoomSummary,
  type StaffPermission,
  type UserPrivilegeGrant,
  type UserProfile,
  type UserRole,
} from '../shared/types';

/* ============================================================================
   Reusable Confirmation Modal (No native window.confirm/window.alert)
   ============================================================================ */
export interface PendingConfirmAction {
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
}

export const ConfirmActionModal: React.FC<{
  pending: PendingConfirmAction | null;
  onClose: () => void;
}> = ({ pending, onClose }) => {
  const [busy, setBusy] = useState(false);
  if (!pending) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#130F1F] border border-[#D4AF37]/45 p-5 space-y-4 shadow-2xl">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              pending.destructive ? 'bg-rose-950/80 text-rose-300 border border-rose-500/40' : 'bg-[#D4AF37]/15 text-[#F3CF65] border border-[#D4AF37]/40'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-white">{pending.title}</h3>
            <p className="text-xs text-[#C4B5FD] mt-1 leading-relaxed">{pending.message}</p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#D6CEE8]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await pending.onConfirm();
                onClose();
              } finally {
                setBusy(false);
              }
            }}
            className={`min-h-[42px] px-5 rounded-xl text-xs font-bold ${
              pending.destructive
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D]'
            } disabled:opacity-50`}
          >
            {busy ? 'Processing...' : pending.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   Staff, Individual Permissions & Custom Roles Tab
   ============================================================================ */
interface StaffTabProps {
  actor: UserProfile;
  staffList: PublicUser[];
  customRoles: CustomRoleDefinition[];
  rooms: RoomSummary[];
  onReload: () => void;
  onNotify: (msg: string) => void;
  onRequestConfirm: (action: PendingConfirmAction) => void;
}

export const StaffPermissionsTab: React.FC<StaffTabProps> = ({
  actor,
  staffList,
  customRoles,
  rooms,
  onReload,
  onNotify,
  onRequestConfirm,
}) => {
  const isOwner = actor.isOwner === true || actor.role === 'super_admin';
  const managers = staffList.filter((s) => s.role === 'manager');

  // New Staff Account Form
  const [newUsername, setNewUsername] = useState('');
  const [newRole, setNewRole] = useState<'manager' | 'admin' | 'coin_seller'>(isOwner ? 'manager' : 'admin');
  const [newCustomRoleId, setNewCustomRoleId] = useState('');
  const [newPerms, setNewPerms] = useState<StaffPermission[]>(['manage_users', 'moderate_room_mic']);
  const [newCommission, setNewCommission] = useState('10');
  const [newManagerId, setNewManagerId] = useState('');
  const [creatingStaff, setCreatingStaff] = useState(false);

  // Edit Existing Staff Modal/Drawer
  const [editingStaff, setEditingStaff] = useState<PublicUser | null>(null);
  const [editRole, setEditRole] = useState<UserRole>('admin');
  const [editCustomRoleId, setEditCustomRoleId] = useState('');
  const [editPerms, setEditPerms] = useState<StaffPermission[]>([]);
  const [editRoomIds, setEditRoomIds] = useState<string[]>([]);
  const [editManagerId, setEditManagerId] = useState('');
  const [editCommission, setEditCommission] = useState('10');
  const [savingEdit, setSavingEdit] = useState(false);

  // Custom Role Form (Owner only)
  const [crName, setCrName] = useState('');
  const [crBase, setCrBase] = useState<'manager' | 'admin' | 'coin_seller'>('admin');
  const [crColor, setCrColor] = useState('#7C3AED');
  const [crDesc, setCrDesc] = useState('');
  const [crPerms, setCrPerms] = useState<StaffPermission[]>(['manage_users', 'moderate_room_mic']);
  const [creatingRole, setCreatingRole] = useState(false);

  const togglePerm = (list: StaffPermission[], setList: (v: StaffPermission[]) => void, perm: StaffPermission) => {
    setList(list.includes(perm) ? list.filter((p) => p !== perm) : [...list, perm]);
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingStaff(true);
    try {
      const cleanQuery = newUsername.trim().replace(/^@/, '');
      const dash = await fetchControlDashboard(cleanQuery);
      const matched = dash.users.find(
        (u) =>
          u.username.toLowerCase() === cleanQuery.toLowerCase() ||
          u.id.toLowerCase() === cleanQuery.toLowerCase() ||
          u.displayName.toLowerCase() === cleanQuery.toLowerCase() ||
          (typeof (u as { email?: string }).email === 'string' &&
            (u as { email?: string }).email!.toLowerCase() === cleanQuery.toLowerCase())
      );
      if (!matched) {
        throw new Error('No existing account matched that username or email.');
      }
      const updated = await updateStaffConfigApi(matched.id, {
        role: newRole,
        customRoleId: newCustomRoleId || null,
        permissions: newPerms,
        assignedRoomIds: [],
        managerId: newManagerId || null,
        commissionRate: Number(newCommission) || 10,
      });
      onNotify(`Assigned ${ROLE_LABELS[updated.staff.role]} access to @${updated.staff.username}`);
      setNewUsername('');
      onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create staff account.');
    } finally {
      setCreatingStaff(false);
    }
  };

  const openEditor = (s: PublicUser) => {
    setEditingStaff(s);
    setEditRole(s.role);
    setEditCustomRoleId(s.customRoleId || '');
    setEditPerms(s.effectivePermissions || s.permissions || []);
    setEditRoomIds(s.assignedRoomIds || []);
    setEditManagerId(s.managerId || '');
    setEditCommission(String(s.commissionRate ?? 10));
  };

  const handleSaveStaffEdit = () => {
    if (!editingStaff) return;
    onRequestConfirm({
      title: `Update Staff Permissions: ${editingStaff.displayName}`,
      message: `Apply role "${ROLE_LABELS[editRole]}", ${editPerms.length} permissions, and ${editRoomIds.length} room assignments?`,
      confirmLabel: 'Save Staff Config',
      onConfirm: async () => {
        setSavingEdit(true);
        try {
          const payload = {
            role: editRole,
            customRoleId: editCustomRoleId || null,
            permissions: editPerms,
            assignedRoomIds: editRoomIds,
            managerId: editManagerId || null,
            commissionRate: Number(editCommission) || 0,
          };
          await updateStaffConfigApi(editingStaff.id, payload);
          onNotify(`Updated staff configuration for @${editingStaff.username}.`);
          setEditingStaff(null);
          onReload();
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Failed to update staff.');
        } finally {
          setSavingEdit(false);
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Create Staff Form */}
        <form onSubmit={handleCreateStaff} className="lg:col-span-6 p-5 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/30 space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-[#F3CF65]" />
            <div>
              <h3 className="font-display text-base font-bold text-[#F3CF65]">
              {isOwner ? 'Assign Manager, Admin or Coin Seller' : 'Assign Admin'}
              </h3>
              <p className="text-[11px] text-[#A89EC0]">Assign staff access to an existing Royal Jutt user by username</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="Existing username (must have signed in)"
              className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[10px] text-[#A89EC0] mb-1">Staff Role</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as 'manager' | 'admin' | 'coin_seller')}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
              >
                {isOwner && <option value="manager">Manager</option>}
                <option value="admin">Admin</option>
                {isOwner && <option value="coin_seller">Coin Seller</option>}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-[#A89EC0] mb-1">Custom Role (Optional)</label>
              <select
                value={newCustomRoleId}
                onChange={(e) => setNewCustomRoleId(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
              >
                <option value="">Default Role Template</option>
                {customRoles.map((cr) => (
                  <option key={cr.id} value={cr.id}>
                    {cr.name} ({ROLE_LABELS[cr.baseRole]})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-[#A89EC0] mb-1">
                {newRole === 'coin_seller' ? 'Seller Commission (%)' : 'Supervising Manager'}
              </label>
              {newRole === 'coin_seller' ? (
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={newCommission}
                  onChange={(e) => setNewCommission(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-[#F3CF65]"
                />
              ) : (
                <select
                  value={newManagerId}
                  onChange={(e) => setNewManagerId(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                >
                  <option value="">No Supervising Manager</option>
                  {managers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName} (@{m.username})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-[#C4B5FD]">Individual Permissions</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto p-2 rounded-xl bg-[#09080D] border border-white/10">
              {ALL_STAFF_PERMISSIONS.map((perm) => (
                <label key={perm.id} className="flex items-start gap-2 text-[11px] text-[#E6DDF7] cursor-pointer py-0.5">
                  <input
                    type="checkbox"
                    checked={newPerms.includes(perm.id)}
                    onChange={() => togglePerm(newPerms, setNewPerms, perm.id)}
                    className="mt-0.5 accent-[#D4AF37]"
                  />
                  <span>{perm.label}</span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={creatingStaff}
            className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {creatingStaff ? 'Assigning Staff...' : 'Assign Staff Role'}
          </button>
        </form>

        {/* Owner Custom Roles Builder */}
        {isOwner && (
          <div className="lg:col-span-6 p-5 rounded-2xl bg-[#130F1F] border border-[#7C3AED]/30 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#C4B5FD]" />
              <div>
                <h3 className="font-display text-base font-bold text-white">Custom Role Builder (Owner)</h3>
                <p className="text-[11px] text-[#A89EC0]">Create custom named role templates with exact permission sets</p>
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setCreatingRole(true);
                try {
                  const rolePayload = {
                    name: crName,
                    baseRole: crBase,
                    badgeColor: crColor,
                    permissions: crPerms,
                    description: crDesc,
                  };
                  await createCustomRoleApi(rolePayload);
                  setCrName('');
                  setCrDesc('');
                  onNotify('Custom role created!');
                  onReload();
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : 'Unable to create custom role.');
                } finally {
                  setCreatingRole(false);
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={crName}
                  onChange={(e) => setCrName(e.target.value)}
                  placeholder="Role Name (e.g. Night Ops Lead)"
                  className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                />
                <div className="flex gap-2">
                  <select
                    value={crBase}
                    onChange={(e) => setCrBase(e.target.value as 'manager' | 'admin' | 'coin_seller')}
                    className="flex-1 min-h-[42px] px-2 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                  >
                    <option value="manager">Manager</option>
                    <option value="admin">Admin</option>
                    <option value="coin_seller">Seller</option>
                  </select>
                  <input
                    type="color"
                    aria-label="Badge color"
                    value={crColor}
                    onChange={(e) => setCrColor(e.target.value)}
                    className="w-11 min-h-[42px] rounded-xl bg-[#09080D] border border-white/15 p-1 cursor-pointer"
                  />
                </div>
              </div>

              <input
                type="text"
                value={crDesc}
                onChange={(e) => setCrDesc(e.target.value)}
                placeholder="Role responsibilities summary"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
              />

              <div className="grid grid-cols-2 gap-1.5 max-h-32 overflow-y-auto p-2 rounded-xl bg-[#09080D] border border-white/10">
                {ALL_STAFF_PERMISSIONS.map((perm) => (
                  <label key={perm.id} className="flex items-start gap-1.5 text-[11px] text-[#E6DDF7] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={crPerms.includes(perm.id)}
                      onChange={() => togglePerm(crPerms, setCrPerms, perm.id)}
                      className="mt-0.5 accent-[#7C3AED]"
                    />
                    <span className="truncate">{perm.label}</span>
                  </label>
                ))}
              </div>

              <button
                type="submit"
                disabled={creatingRole}
                className="w-full min-h-[42px] rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold"
              >
                {creatingRole ? 'Saving Role...' : 'Create Custom Role'}
              </button>
            </form>

            {customRoles.length > 0 && (
              <div className="space-y-2 max-h-44 overflow-y-auto pt-2 border-t border-white/10">
                {customRoles.map((cr) => (
                  <div key={cr.id} className="p-2.5 rounded-xl bg-[#0B0912] border border-white/10 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cr.badgeColor }} />
                        <span className="text-xs font-bold text-white truncate">{cr.name}</span>
                        <span className="text-[10px] text-[#C4B5FD]">({ROLE_LABELS[cr.baseRole]})</span>
                      </div>
                      <div className="text-[10px] text-[#A89EC0] truncate">{cr.permissions.length} permissions · {cr.description || 'Custom template'}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onRequestConfirm({
                          title: `Delete Custom Role "${cr.name}"?`,
                          message: 'Staff currently assigned this role will revert to default role permissions.',
                          confirmLabel: 'Delete Role',
                          destructive: true,
                          onConfirm: async () => {
                            await deleteCustomRoleApi(cr.id);
                            onNotify(`Deleted custom role "${cr.name}".`);
                            onReload();
                          },
                        })
                      }
                      className="min-h-[34px] px-2.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Active Staff Directory & Permission Editor */}
      <section className="p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#F3CF65]" />
              Staff Roster &amp; Individual Permissions ({staffList.length})
            </h3>
            <p className="text-xs text-[#A89EC0]">Click Configure on any Manager, Admin, or Coin Seller to edit granular access & assigned rooms.</p>
          </div>
        </div>

        <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
          {staffList.map((s) => {
            const canEdit = isOwner || (actor.role === 'manager' && s.role === 'admin');
            return (
              <div key={s.id} className="p-3.5 rounded-xl bg-[#0B0912] border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img src={s.avatarUrl || AVATAR_OPTIONS[0].url} alt={s.displayName} className="w-10 h-10 rounded-xl object-cover border border-[#D4AF37]/40 shrink-0" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white truncate">{s.displayName}</span>
                      <span className="text-xs text-[#8E83A8]">@{s.username}</span>
                      <span className="px-2 py-0.5 rounded bg-[#7C3AED]/25 text-[#C4B5FD] text-[10px] font-bold uppercase">
                        {s.customRoleName || ROLE_LABELS[s.role]}
                      </span>
                      {s.role === 'coin_seller' && (
                        <span className="px-2 py-0.5 rounded bg-[#D4AF37]/20 text-[#F3CF65] text-[10px] font-mono-num font-bold">
                          {s.commissionRate ?? 10}% Comm
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#A89EC0] mt-0.5 truncate">
                      {(s.effectivePermissions || []).length} permissions · {(s.assignedRoomIds || []).length || 'All'} rooms
                    </div>
                  </div>
                </div>

                {canEdit && s.role !== 'super_admin' && (
                  <button
                    type="button"
                    onClick={() => openEditor(s)}
                    className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37]/15 hover:bg-[#D4AF37]/30 border border-[#D4AF37]/45 text-[#F3CF65] text-xs font-bold shrink-0"
                  >
                    Configure Permissions
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Edit Staff Modal */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#130F1F] border border-[#D4AF37]/45 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#F3CF65]">
                  Configure Staff: {editingStaff.displayName} (@{editingStaff.username})
                </h3>
                <p className="text-xs text-[#A89EC0]">Security Lock: Staff cannot receive Super Admin / Owner privileges here unless granted by Owner in Users tab.</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="min-h-[38px] px-3 rounded-lg bg-white/5 text-xs text-white"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[#A89EC0] mb-1">Role</label>
                <select
                  value={editRole}
                  disabled={!isOwner}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white disabled:opacity-50"
                >
                  {(['manager', 'admin', 'coin_seller', 'bd', 'agency', 'user'] as UserRole[]).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#A89EC0] mb-1">Custom Role</label>
                <select
                  value={editCustomRoleId}
                  onChange={(e) => setEditCustomRoleId(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                >
                  <option value="">None (Use Individual Perms)</option>
                  {customRoles.map((cr) => (
                    <option key={cr.id} value={cr.id}>
                      {cr.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#A89EC0] mb-1">Commission (%) / Manager</label>
                {editRole === 'coin_seller' ? (
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={editCommission}
                    onChange={(e) => setEditCommission(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-[#F3CF65]"
                  />
                ) : (
                  <select
                    value={editManagerId}
                    disabled={!isOwner}
                    onChange={(e) => setEditManagerId(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white disabled:opacity-50"
                  >
                    <option value="">No Manager</option>
                    {managers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.displayName}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#C4B5FD]">Individual Permissions</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-xl bg-[#09080D] border border-white/10 max-h-48 overflow-y-auto">
                {ALL_STAFF_PERMISSIONS.map((perm) => (
                  <label key={perm.id} className="flex items-start gap-2 text-xs text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editPerms.includes(perm.id)}
                      onChange={() => togglePerm(editPerms, setEditPerms, perm.id)}
                      className="mt-1 accent-[#D4AF37]"
                    />
                    <div>
                      <div className="font-semibold">{perm.label}</div>
                      <div className="text-[10px] text-[#8E83A8]">{perm.description}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#F3CF65]">Assigned Rooms (empty = unrestricted)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-3 rounded-xl bg-[#09080D] border border-white/10 max-h-36 overflow-y-auto">
                {rooms.map((rm) => (
                  <label key={rm.id} className="flex items-center gap-2 text-xs text-[#E6DDF7] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editRoomIds.includes(rm.id)}
                      onChange={() =>
                        setEditRoomIds((prev) =>
                          prev.includes(rm.id) ? prev.filter((id) => id !== rm.id) : [...prev, rm.id]
                        )
                      }
                      className="accent-[#7C3AED]"
                    />
                    <span className="truncate">{rm.name}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="min-h-[42px] px-4 rounded-xl bg-white/5 text-xs font-semibold text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={handleSaveStaffEdit}
                className="min-h-[42px] px-5 rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   Frames, VIP Entry Animations & Membership Privileges Tab
   ============================================================================ */
interface FramesTabProps {
  actor: UserProfile;
  frames: CustomFrameDefinition[];
  grants: UserPrivilegeGrant[];
  users?: PublicUser[];
  canCreateFrames: boolean;
  onReload: () => void;
  onNotify: (msg: string) => void;
  onRequestConfirm: (action: PendingConfirmAction) => void;
}

export const FramesEntryTab: React.FC<FramesTabProps> = ({
  actor,
  frames,
  grants,
  users = [],
  canCreateFrames,
  onReload,
  onNotify,
  onRequestConfirm,
}) => {
  const isOwner = actor.role === 'super_admin';
  const [fName, setFName] = useState('');
  const [fCat, setFCat] = useState<'frame' | 'entry' | 'membership'>('frame');
  const [fLevel, setFLevel] = useState<MembershipLevel>('vip');
  const [fBadge, setFBadge] = useState('ROYAL VIP');
  const [fPrimary, setFPrimary] = useState('#D4AF37');
  const [fSecondary, setFSecondary] = useState('#7C3AED');
  const [fAnim, setFAnim] = useState<'shimmer' | 'pulse' | 'aurora' | 'crown_rain'>('shimmer');
  const [fImageUrl, setFImageUrl] = useState<string | null>(null);
  const [uploadingFrameImg, setUploadingFrameImg] = useState(false);
  const frameImgInputRef = React.useRef<HTMLInputElement | null>(null);
  const [fDays, setFDays] = useState('30');
  const [fPrice, setFPrice] = useState('50000');
  const [fStaffApproved, setFStaffApproved] = useState(true);
  const [creatingFrame, setCreatingFrame] = useState(false);

  const [targetIdentifier, setTargetIdentifier] = useState('');
  const [selectedFrameId, setSelectedFrameId] = useState(frames[0]?.id || '');
  const [grantDays, setGrantDays] = useState('30');
  const [grantNote, setGrantNote] = useState('');
  const [equipImmediately, setEquipImmediately] = useState(true);
  const [assigning, setAssigning] = useState(false);

  const assignableFrames = isOwner ? frames : frames.filter((f) => f.approvedForStaff && f.enabled !== false);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Create Unlimited Custom Frames / Entry / Membership */}
        {canCreateFrames && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCreatingFrame(true);
              try {
                const res = await createCustomFrameApi({
                  name: fName,
                  category: fCat,
                  membershipLevel: fLevel,
                  badgeLabel: fBadge,
                  primaryColor: fPrimary,
                  secondaryColor: fSecondary,
                  animationStyle: fAnim,
                  frameImageUrl: fImageUrl,
                  enabled: true,
                  defaultDurationDays: Number(fDays) || 0,
                  approvedForStaff: fStaffApproved,
                  priceCoins: Number(fPrice) || 0,
                });
                setFName('');
                setFImageUrl(null);
                setSelectedFrameId(res.frame.id);
                onNotify(`Created custom ${res.frame.category}: ${res.frame.name}`);
                onReload();
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Unable to create frame.');
              } finally {
                setCreatingFrame(false);
              }
            }}
            className="lg:col-span-6 p-5 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/30 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#F3CF65]" />
                <div>
                  <h3 className="font-display text-base font-bold text-[#F3CF65]">Create HD Frame / Entry / VIP Pass</h3>
                  <p className="text-[11px] text-[#A89EC0]">Upload PNG/GIF/WebP VIP frames or craft metallic SVG frames</p>
                </div>
              </div>
              <AvatarWithFrame
                avatarUrl={actor.avatarUrl}
                displayName={actor.displayName}
                frameId="custom:preview"
                frameMeta={{
                  id: 'preview',
                  name: fName || 'Preview',
                  badgeLabel: fBadge || 'VIP',
                  primaryColor: fPrimary,
                  secondaryColor: fSecondary,
                  animationStyle: fAnim,
                  frameImageUrl: fImageUrl,
                }}
                size="md"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={fName}
                onChange={(e) => setFName(e.target.value)}
                placeholder="Name (e.g. Emerald Phoenix Frame)"
                className="min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
              />
              <input
                type="text"
                value={fBadge}
                onChange={(e) => setFBadge(e.target.value)}
                placeholder="Badge Label (e.g. ROYAL VIP)"
                className="min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-[#F3CF65]"
              />
              <select
                value={fCat}
                onChange={(e) => setFCat(e.target.value as 'frame' | 'entry' | 'membership')}
                className="min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
              >
                <option value="frame">Profile / Avatar Frame</option>
                <option value="entry">VIP Entry Animation</option>
                <option value="membership">Membership Level Pass</option>
              </select>
              <select
                value={fLevel}
                onChange={(e) => setFLevel(e.target.value as MembershipLevel)}
                className="min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
              >
                {Object.entries(MEMBERSHIP_LEVEL_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
              <select
                value={fAnim}
                onChange={(e) => setFAnim(e.target.value as 'shimmer' | 'pulse' | 'aurora' | 'crown_rain')}
                className="min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
              >
                <option value="shimmer">Gold Shimmer Effect</option>
                <option value="pulse">Neon Pulse Ring</option>
                <option value="aurora">Aurora Comet Sweep</option>
                <option value="crown_rain">Imperial Crown Rain</option>
              </select>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  max={3650}
                  value={fDays}
                  onChange={(e) => setFDays(e.target.value)}
                  placeholder="Days (0=Lifetime)"
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                />
                <input type="color" value={fPrimary} onChange={(e) => setFPrimary(e.target.value)} className="w-10 min-h-[42px] rounded-xl bg-[#09080D] border border-white/15 p-1" />
                <input type="color" value={fSecondary} onChange={(e) => setFSecondary(e.target.value)} className="w-10 min-h-[42px] rounded-xl bg-[#09080D] border border-white/15 p-1" />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#A89EC0]">Coin Value:</span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={fPrice}
                  onChange={(e) => setFPrice(e.target.value)}
                  className="w-28 min-h-[38px] px-2.5 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-[#F3CF65]"
                />
              </div>
              <input
                ref={frameImgInputRef}
                type="file"
                accept="image/png,image/webp,image/gif,image/jpeg"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setUploadingFrameImg(true);
                  try {
                    const up = await uploadCustomFrameMediaApi(file);
                    setFImageUrl(up.frameImageUrl);
                    onNotify('Uploaded HD frame art! Preview updated.');
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Unable to upload frame art.');
                  } finally {
                    setUploadingFrameImg(false);
                  }
                }}
              />
              <button
                type="button"
                disabled={uploadingFrameImg}
                onClick={() => frameImgInputRef.current?.click()}
                className="min-h-[38px] px-3 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                {uploadingFrameImg ? 'Uploading...' : fImageUrl ? 'Art Uploaded ✓' : 'Upload PNG/GIF Frame'}
              </button>
              {fImageUrl && (
                <button
                  type="button"
                  onClick={() => setFImageUrl(null)}
                  className="min-h-[38px] px-2.5 rounded-xl bg-white/5 text-[11px] text-[#C4B5FD]"
                >
                  Use SVG Ring
                </button>
              )}
              <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={fStaffApproved}
                  onChange={(e) => setFStaffApproved(e.target.checked)}
                  className="accent-[#D4AF37]"
                />
                Approved for Staff
              </label>
            </div>

            <button
              type="submit"
              disabled={creatingFrame}
              className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold"
            >
              {creatingFrame ? 'Creating...' : 'Create Custom Frame / Privilege'}
            </button>
          </form>
        )}

        {/* Assign Privilege / Frame to User */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const fid = selectedFrameId || assignableFrames[0]?.id;
            if (!fid) return;
            setAssigning(true);
            try {
              const cleanTarget = targetIdentifier.trim().replace(/^@/, '').toLowerCase();
              const matchedUser = users.find(
                (u) =>
                  u.id === targetIdentifier.trim() ||
                  u.username.toLowerCase() === cleanTarget ||
                  u.displayName.toLowerCase() === cleanTarget
              );
              const selectedFrame = frames.find((f) => f.id === fid);
              if (equipImmediately && matchedUser && selectedFrame?.category === 'frame') {
                await equipUserFrameApi(matchedUser.id, fid, Number(grantDays) || 0);
                onNotify(`Granted & equipped "${selectedFrame.name}" directly onto @${matchedUser.username}!`);
              } else {
                const res = await assignUserPrivilegeApi({
                  targetIdentifier,
                  frameId: fid,
                  durationDays: Number(grantDays) || 0,
                  note: grantNote,
                });
                onNotify(`Assigned "${res.grant.frameName}" to @${res.grant.username || targetIdentifier}`);
              }
              setTargetIdentifier('');
              setGrantNote('');
              onReload();
            } catch (err) {
              onNotify(err instanceof Error ? err.message : 'Unable to assign privilege.');
            } finally {
              setAssigning(false);
            }
          }}
          className={`${canCreateFrames ? 'lg:col-span-6' : 'lg:col-span-12'} p-5 rounded-2xl bg-[#130F1F] border border-[#7C3AED]/35 space-y-3`}
        >
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#C4B5FD]" />
            <div>
              <h3 className="font-display text-base font-bold text-white">Grant &amp; Equip VIP Frame / Entry Pass</h3>
              <p className="text-[11px] text-[#A89EC0]">
                {isOwner ? 'Owner can grant & equip any VIP frame directly onto any member.' : 'Managers & Admins can assign Owner-approved privileges.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={targetIdentifier}
              onChange={(e) => setTargetIdentifier(e.target.value)}
              placeholder="Recipient @username or email"
              className="min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
            />
            <select
              value={selectedFrameId || assignableFrames[0]?.id || ''}
              onChange={(e) => setSelectedFrameId(e.target.value)}
              className="min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
            >
              {assignableFrames.map((fr) => (
                <option key={fr.id} value={fr.id}>
                  {fr.name} ({fr.category} · {fr.membershipLevel.toUpperCase()})
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              max={3650}
              value={grantDays}
              onChange={(e) => setGrantDays(e.target.value)}
              placeholder="Expiry days (0 = lifetime)"
              className="min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-[#F3CF65]"
            />
            <input
              type="text"
              value={grantNote}
              onChange={(e) => setGrantNote(e.target.value)}
              placeholder="Reason / Note"
              className="min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#F3CF65] cursor-pointer">
            <input
              type="checkbox"
              checked={equipImmediately}
              onChange={(e) => setEquipImmediately(e.target.checked)}
              className="w-4 h-4 accent-[#D4AF37]"
            />
            Equip frame on user&apos;s avatar immediately
          </label>

          <button
            type="submit"
            disabled={assigning || assignableFrames.length === 0}
            className="w-full min-h-[44px] rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold disabled:opacity-40"
          >
            {assigning ? 'Applying...' : equipImmediately ? 'Grant & Equip VIP Frame Now' : 'Grant Privilege / Frame'}
          </button>

          {/* Catalog Preview Strip */}
          <div className="pt-2 border-t border-white/10 space-y-2">
            <div className="text-[11px] font-semibold text-[#C4B5FD]">Available Frames &amp; Entry Passes ({frames.length})</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto">
              {frames.map((fr) => (
                <div
                  key={fr.id}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                    fr.enabled === false ? 'bg-rose-950/20 border-rose-500/35 opacity-70' : 'bg-[#0B0912] border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarWithFrame
                      avatarUrl={AVATAR_OPTIONS[0].url}
                      displayName={fr.name}
                      frameId={`custom:${fr.id}`}
                      frameMeta={{
                        id: fr.id,
                        name: fr.name,
                        badgeLabel: fr.badgeLabel,
                        primaryColor: fr.primaryColor,
                        secondaryColor: fr.secondaryColor,
                        animationStyle: fr.animationStyle,
                        frameImageUrl: fr.frameImageUrl || null,
                      }}
                      size="xs"
                      showBadgeCrest={false}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{fr.name}</div>
                      <div className="text-[10px] text-[#A89EC0]">
                        {fr.category} · {fr.defaultDurationDays === 0 ? 'Lifetime' : `${fr.defaultDurationDays}d`} ·{' '}
                        {fr.enabled === false ? 'Disabled' : 'Active'}
                      </div>
                    </div>
                  </div>
                  {isOwner && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await updateCustomFrameApi(fr.id, { enabled: fr.enabled === false });
                            onNotify(`${fr.enabled === false ? 'Enabled' : 'Disabled'} frame "${fr.name}".`);
                            onReload();
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Unable to update frame.');
                          }
                        }}
                        className="min-h-[30px] px-2 rounded-lg bg-white/10 text-[10px] font-bold text-[#F3CF65]"
                      >
                        {fr.enabled === false ? 'Enable' : 'Disable'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRequestConfirm({
                            title: `Delete "${fr.name}"?`,
                            message: 'Delete this custom frame template from the catalog?',
                            confirmLabel: 'Delete Frame',
                            destructive: true,
                            onConfirm: async () => {
                              await deleteCustomFrameApi(fr.id);
                              onNotify(`Deleted frame "${fr.name}".`);
                              onReload();
                            },
                          })
                        }
                        className="min-h-[30px] px-2 rounded-lg bg-rose-950/60 text-rose-200 text-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </form>
      </div>

      {/* Active & Past Privilege Grants with Renew / Revoke */}
      <section className="p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-3">
        <h3 className="font-display text-lg font-bold text-white">Assigned Frames &amp; Entry Privileges ({grants.length})</h3>
        {grants.length === 0 ? (
          <p className="text-xs text-[#8E83A8] py-4 text-center">No frame or VIP entry grants issued yet.</p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {grants.map((g) => (
              <div key={g.id} className="p-3 rounded-xl bg-[#0B0912] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-white">{g.displayName || g.userId}</span>
                    {g.username && <span className="text-[#8E83A8]">@{g.username}</span>}
                    <span className="px-2 py-0.5 rounded bg-[#D4AF37]/20 text-[#F3CF65] font-bold text-[10px]">
                      {g.frameName}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        g.status === 'active'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : g.status === 'revoked'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-white/10 text-[#A89EC0]'
                      }`}
                    >
                      {g.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#A89EC0] mt-0.5">
                    By {g.grantedByName} · {g.expiresAt ? `Expires ${new Date(g.expiresAt).toLocaleDateString()}` : 'Lifetime'}
                    {g.note ? ` · ${g.note}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await actOnPrivilegeGrantApi(g.id, 'renew', 30);
                      onNotify(`Renewed "${g.frameName}" for +30 days.`);
                      onReload();
                    }}
                    className="min-h-[36px] px-3 rounded-lg bg-[#7C3AED]/25 border border-[#7C3AED]/45 text-[#C4B5FD] text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Renew 30d
                  </button>
                  {g.status === 'active' && (
                    <button
                      type="button"
                      onClick={() =>
                        onRequestConfirm({
                          title: `Revoke "${g.frameName}"?`,
                          message: `Immediately revoke ${g.displayName || 'this user'}'s frame/entry privilege?`,
                          confirmLabel: 'Revoke Privilege',
                          destructive: true,
                          onConfirm: async () => {
                            await actOnPrivilegeGrantApi(g.id, 'revoke');
                            onNotify('Privilege revoked.');
                            onReload();
                          },
                        })
                      }
                      className="min-h-[36px] px-3 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs font-semibold"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

/* ============================================================================
   Coin Packages & Coin Seller Desk Tab
   ============================================================================ */
interface PackagesTabProps {
  actor: UserProfile;
  packages: CoinPackageItem[];
  sales: CoinSaleRecord[];
  onReload: () => void;
  onNotify: (msg: string) => void;
  onRequestConfirm: (action: PendingConfirmAction) => void;
}

export const CoinPackagesSellerTab: React.FC<PackagesTabProps> = ({
  actor,
  packages,
  sales,
  onReload,
  onNotify,
  onRequestConfirm,
}) => {
  const isOwner = actor.role === 'super_admin';
  const canSell = isOwner || actor.role === 'coin_seller' || (actor.effectivePermissions || []).includes('sell_coin_packages');
  const enabledPackages = packages.filter((p) => p.enabled);

  const [buyerId, setBuyerId] = useState('');
  const [selectedPkgId, setSelectedPkgId] = useState(enabledPackages[0]?.id || packages[0]?.id || '');
  const [saleNote, setSaleNote] = useState('');

  const [pName, setPName] = useState('');
  const [pCoins, setPCoins] = useState('500000');
  const [pBonus, setPBonus] = useState('50000');
  const [pPrice, setPPrice] = useState('$9.99');
  const [pComm, setPComm] = useState('10');
  const [pNeedsApproval, setPNeedsApproval] = useState(false);

  const activePkg = packages.find((p) => p.id === (selectedPkgId || enabledPackages[0]?.id));
  const totalCommissionEarned = sales
    .filter((s) => s.status === 'completed' && (actor.role !== 'coin_seller' || s.sellerId === actor.id))
    .reduce((acc, s) => acc + s.commissionCoins, 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Coin Seller Authorized Checkout Desk */}
        {canSell && (
          <div className={`${isOwner ? 'lg:col-span-6' : 'lg:col-span-12'} p-5 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/35 space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-[#F3CF65]" />
                <div>
                  <h3 className="font-display text-base font-bold text-[#F3CF65]">Coin Seller Package Desk</h3>
                  <p className="text-[11px] text-[#A89EC0]">Security Lock: Sellers cannot credit their own account or alter transaction history</p>
                </div>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-[#09080D] border border-[#D4AF37]/30 text-right font-mono-num">
                <div className="text-[10px] text-[#A89EC0]">Commission Total</div>
                <div className="text-xs font-bold text-emerald-400">+{totalCommissionEarned.toLocaleString()}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {enabledPackages.map((pkg) => {
                const selected = (selectedPkgId || enabledPackages[0]?.id) === pkg.id;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setSelectedPkgId(pkg.id)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      selected ? 'bg-[#261844] border-[#D4AF37]' : 'bg-[#09080D] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-white truncate">{pkg.name}</span>
                      <span className="text-xs font-mono-num font-bold text-[#F3CF65]">{pkg.priceLabel}</span>
                    </div>
                    <div className="text-[11px] font-mono-num text-[#C4B5FD] mt-1">
                      {pkg.coins.toLocaleString()} + {pkg.bonusCoins.toLocaleString()} Bonus · {pkg.commissionPct}% Comm
                    </div>
                    {pkg.requiresApproval && (
                      <div className="text-[10px] text-amber-300 mt-0.5 flex items-center gap-1">
                        <Lock className="w-3 h-3" /> Requires Owner Approval
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={buyerId}
                onChange={(e) => setBuyerId(e.target.value)}
                placeholder="Buyer @username or email"
                className="min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
              />
              <input
                type="text"
                value={saleNote}
                onChange={(e) => setSaleNote(e.target.value)}
                placeholder="Receipt / Order reference note"
                className="min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
              />
            </div>

            <button
              type="button"
              disabled={!buyerId.trim() || !activePkg}
              onClick={() => {
                if (!activePkg) return;
                onRequestConfirm({
                  title: `Sell "${activePkg.name}" to ${buyerId.trim()}?`,
                  message: `Credits ${(activePkg.coins + activePkg.bonusCoins).toLocaleString()} Royal Coins (${activePkg.priceLabel}). Seller commission: ${Math.max(activePkg.commissionPct, actor.commissionRate || 0)}%.`,
                  confirmLabel: 'Execute Authorized Sale',
                  onConfirm: async () => {
                    try {
                      const res = await sellCoinPackageApi({
                        buyerIdentifier: buyerId.trim(),
                        packageId: activePkg.id,
                        note: saleNote.trim(),
                      });
                      setBuyerId('');
                      setSaleNote('');
                      onNotify(
                        res.status === 'pending'
                          ? 'Package sale queued for Owner authorization!'
                          : `Sold ${activePkg.name} to @${res.sale.buyerUsername} (+${res.sale.coinsCredited.toLocaleString()} coins)!`
                      );
                      onReload();
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Coin package sale failed.');
                    }
                  },
                });
              }}
              className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D] text-xs font-extrabold disabled:opacity-40"
            >
              Sell Package &amp; Record Transaction
            </button>
          </div>
        )}

        {/* Owner Coin Package Manager */}
        {isOwner && (
          <div className="lg:col-span-6 p-5 rounded-2xl bg-[#130F1F] border border-[#7C3AED]/35 space-y-4">
            <div className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-[#C4B5FD]" />
              <div>
                <h3 className="font-display text-base font-bold text-white">Create &amp; Configure Coin Packages</h3>
                <p className="text-[11px] text-[#A89EC0]">Define virtual coin bundles, bonus amounts & seller commission rates</p>
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await createCoinPackageApi({
                    name: pName,
                    coins: Number(pCoins) || 100000,
                    bonusCoins: Number(pBonus) || 0,
                    priceLabel: pPrice,
                    commissionPct: Number(pComm) || 10,
                    requiresApproval: pNeedsApproval,
                  });
                  setPName('');
                  onNotify('Created new coin package!');
                  onReload();
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : 'Failed to create package.');
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  placeholder="Package Name (e.g. Sultan Box)"
                  className="min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                />
                <input
                  type="text"
                  required
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  placeholder="Display Price ($9.99)"
                  className="min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                />
                <input
                  type="number"
                  min={1000}
                  value={pCoins}
                  onChange={(e) => setPCoins(e.target.value)}
                  placeholder="Base Coins"
                  className="min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-[#F3CF65]"
                />
                <input
                  type="number"
                  min={0}
                  value={pBonus}
                  onChange={(e) => setPBonus(e.target.value)}
                  placeholder="Bonus Coins"
                  className="min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-emerald-300"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[#A89EC0]">Commission %:</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={pComm}
                    onChange={(e) => setPComm(e.target.value)}
                    className="w-20 min-h-[38px] px-2.5 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-[#E6DDF7] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pNeedsApproval}
                    onChange={(e) => setPNeedsApproval(e.target.checked)}
                    className="accent-[#7C3AED]"
                  />
                  Require Owner Approval
                </label>
              </div>

              <button type="submit" className="w-full min-h-[42px] rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold">
                Add Coin Package
              </button>
            </form>

            <div className="space-y-1.5 max-h-40 overflow-y-auto pt-2 border-t border-white/10">
              {packages.map((pkg) => (
                <div key={pkg.id} className="p-2 rounded-xl bg-[#0B0912] border border-white/10 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-white truncate">
                    {pkg.name} · {(pkg.coins + pkg.bonusCoins).toLocaleString()} coins ({pkg.commissionPct}%)
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await toggleCoinPackageApi(pkg.id, !pkg.enabled);
                      onReload();
                    }}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold ${
                      pkg.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-[#A89EC0]'
                    }`}
                  >
                    {pkg.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Immutable Sales & Commissions Transaction History */}
      <section className="p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-3">
        <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
          <Coins className="w-5 h-5 text-[#F3CF65]" />
          {actor.role === 'coin_seller' ? 'My Sales & Commission History' : 'All Coin Package Sales & Commissions'} ({sales.length})
        </h3>
        {sales.length === 0 ? (
          <p className="text-xs text-[#8E83A8] py-4 text-center">No coin package sales recorded yet.</p>
        ) : (
          <div className="divide-y divide-white/5 max-h-96 overflow-y-auto">
            {sales.map((s) => (
              <div key={s.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-white">{s.packageName}</span>
                    <span className="text-[#C4B5FD]">→ {s.buyerDisplayName} (@{s.buyerUsername})</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        s.status === 'completed'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : s.status === 'pending'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#A89EC0] mt-0.5">
                    Seller: {s.sellerName} · {s.approvedByName ? `Auth: ${s.approvedByName}` : 'Pending Owner review'}
                    {s.note ? ` · ${s.note}` : ''}
                  </div>
                </div>
                <div className="text-right font-mono-num shrink-0">
                  <div className="text-[#F3CF65] font-bold">+{s.coinsCredited.toLocaleString()} coins</div>
                  <div className="text-[11px] text-emerald-400">
                    Comm: +{s.commissionCoins.toLocaleString()} ({s.commissionPct}%)
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

/* ============================================================================
   Sensitive Approvals & Financial / Activity Reports Tab
   ============================================================================ */
interface ApprovalsReportsTabProps {
  pendingRequests: CoinAdjustmentRequest[];
  reports: ControlFinancialReport | null;
  canApprove: boolean;
  onReload: () => void;
  onNotify: (msg: string) => void;
  onRequestConfirm: (action: PendingConfirmAction) => void;
}

export const ApprovalsReportsTab: React.FC<ApprovalsReportsTabProps> = ({
  pendingRequests,
  reports,
  canApprove,
  onReload,
  onNotify,
  onRequestConfirm,
}) => {
  return (
    <div className="space-y-6">
      {/* Sensitive Coin Adjustment Approval Queue */}
      {canApprove && (
        <section className="p-5 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/35 space-y-3">
          <div>
            <h3 className="font-display text-lg font-bold text-[#F3CF65] flex items-center gap-2">
              <Lock className="w-5 h-5" />
              Sensitive Coin Approval Queue ({pendingRequests.filter((r) => r.status === 'pending').length} Pending)
            </h3>
            <p className="text-xs text-[#A89EC0]">Large coin adjustments or approval-gated package sales require Owner authorization before balance changes.</p>
          </div>

          {pendingRequests.length === 0 ? (
            <p className="text-xs text-[#8E83A8] py-4 text-center">No coin adjustment requests in queue.</p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {pendingRequests.map((req) => (
                <div key={req.id} className="p-3 rounded-xl bg-[#0B0912] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-white">{req.requesterName}</span>
                      <span className="text-[#A89EC0]">→ {req.targetDisplayName} (@{req.targetUsername})</span>
                      <span className="font-mono-num font-bold text-[#F3CF65]">
                        {req.delta >= 0 ? `+${req.delta.toLocaleString()}` : req.delta.toLocaleString()} coins
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          req.status === 'pending'
                            ? 'bg-amber-500/20 text-amber-300'
                            : req.status === 'approved'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#A89EC0] mt-0.5">
                      {req.reason} · {new Date(req.createdAt).toLocaleString()}
                    </div>
                  </div>

                  {req.status === 'pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onRequestConfirm({
                            title: 'Approve Coin Adjustment?',
                            message: `Credit ${req.delta.toLocaleString()} Royal Coins to ${req.targetDisplayName}?`,
                            confirmLabel: 'Approve & Credit',
                            onConfirm: async () => {
                              await reviewCoinRequestApi(req.id, 'approved');
                              onNotify('Coin request approved and credited.');
                              onReload();
                            },
                          })
                        }
                        className="min-h-[38px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRequestConfirm({
                            title: 'Reject Coin Adjustment?',
                            message: `Decline ${req.requesterName}'s request for ${req.targetDisplayName}?`,
                            confirmLabel: 'Reject Request',
                            destructive: true,
                            onConfirm: async () => {
                              await reviewCoinRequestApi(req.id, 'rejected');
                              onNotify('Coin request rejected.');
                              onReload();
                            },
                          })
                        }
                        className="min-h-[38px] px-3.5 rounded-lg bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Financial & Activity Reports */}
      {reports && (
        <section className="p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#C4B5FD]" />
            <div>
              <h3 className="font-display text-lg font-bold text-white">Financial &amp; Activity Reports</h3>
              <p className="text-xs text-[#A89EC0]">Real-time coin sales, commissions, 20s auto-games pool telemetry & gift volume</p>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-[#0B0912] border border-white/10">
              <div className="text-[11px] text-[#A89EC0]">Package Sales Volume</div>
              <div className="font-mono-num text-lg font-bold text-[#F3CF65] mt-1">
                {reports.salesSummary.totalCoinsSold.toLocaleString()}
              </div>
              <div className="text-[10px] text-[#C4B5FD]">{reports.salesSummary.totalSalesCount} orders</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0B0912] border border-white/10">
              <div className="text-[11px] text-[#A89EC0]">Seller Commissions</div>
              <div className="font-mono-num text-lg font-bold text-emerald-400 mt-1">
                {reports.salesSummary.totalCommissions.toLocaleString()}
              </div>
              <div className="text-[10px] text-[#A89EC0]">{reports.economy.totalStaff} active staff</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0B0912] border border-white/10">
              <div className="text-[11px] text-[#A89EC0]">Auto-Game Wagers</div>
              <div className="font-mono-num text-lg font-bold text-white mt-1">
                {reports.gamesStats.totalWagered.toLocaleString()}
              </div>
              <div className="text-[10px] text-emerald-300">Paid {reports.gamesStats.totalPaidOut.toLocaleString()} ({reports.gamesStats.totalAutoBets} bets)</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0B0912] border border-white/10">
              <div className="text-[11px] text-[#A89EC0]">24h Room Gifts</div>
              <div className="font-mono-num text-lg font-bold text-[#C4B5FD] mt-1">
                {reports.gifts24h.giftVolume24h.toLocaleString()}
              </div>
              <div className="text-[10px] text-[#A89EC0]">{reports.gifts24h.giftCount24h} gifts sent</div>
            </div>
          </div>

          {reports.sellerBreakdown.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-xs font-bold text-[#F3CF65] flex items-center gap-1.5">
                <Users className="w-4 h-4" /> Coin Seller Performance Breakdown
              </div>
              <div className="divide-y divide-white/5">
                {reports.sellerBreakdown.map((row) => (
                  <div key={row.sellerId} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-white">{row.sellerName}</span>
                      <span className="text-[#A89EC0] ml-2">({row.salesCount} completed sales)</span>
                    </div>
                    <div className="text-right font-mono-num">
                      <span className="text-[#F3CF65] font-bold">{row.coinsSold.toLocaleString()} sold</span>
                      <span className="text-emerald-400 ml-3">+{row.commissionEarned.toLocaleString()} comm</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
