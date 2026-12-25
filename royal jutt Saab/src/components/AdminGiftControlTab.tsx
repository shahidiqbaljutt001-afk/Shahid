import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArchiveRestore,
  CloudCheck,
  Coins,
  Crown,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Gift as GiftIcon,
  ImagePlus,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  createCustomGift,
  deleteCustomGift,
  exportGiftsBackupApi,
  fetchControlGiftsApi,
  fetchGiftAdminsApi,
  restoreGiftsBackupApi,
  setGiftAdminApi,
  syncCloudGiftsToServerApi,
  updateControlGiftApi,
  uploadGiftMedia,
  type GiftAdminCandidate,
} from '../services/api';
import { ROLE_LABELS, type GiftCategory, type GiftItem, type UserProfile } from '../shared/types';
import type { PendingConfirmAction } from './AdvancedAdminTabs';

interface CloudGiftBackupRecord {
  id: string;
  note: string;
  giftCount: number;
  gifts: GiftItem[];
}

interface AdminGiftControlTabProps {
  actor: UserProfile;
  isOwner: boolean;
  onNotify: (msg: string) => void;
  onRequestConfirm: (action: PendingConfirmAction) => void;
}

const GIFT_CATEGORIES: Array<{ id: GiftCategory; label: string }> = [
  { id: 'classic', label: 'Classic' },
  { id: 'cp', label: 'CP Gift' },
  { id: 'lucky', label: 'Lucky Gift' },
  { id: 'exclusive', label: 'Exclusive' },
  { id: 'vip', label: 'VIP 💎' },
  { id: 'svip', label: 'SVIP 🦍' },
];

function isImageMediaUrl(url: string): boolean {
  return /^data:image\//i.test(url) || /\.(png|jpe?g|webp|gif)(?:$|[?#])/i.test(url);
}

function validateDirectMediaUrl(url: string): void {
  if (!url) return;
  if (
    url.length <= 950 * 1024 &&
    /^data:(image\/(webp|jpeg|png|gif)|video\/(mp4|webm|quicktime));base64,[A-Za-z0-9+/]+=*$/.test(url)
  ) return;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return;
  } catch {
    // Surface the same validation message for malformed URLs.
  }
  throw new Error('Enter a valid direct HTTPS or HTTP video/GIF URL.');
}

export const AdminGiftControlTab: React.FC<AdminGiftControlTabProps> = ({
  actor,
  isOwner,
  onNotify,
  onRequestConfirm,
}) => {
  const [builtIn, setBuiltIn] = useState<GiftItem[]>([]);
  const [custom, setCustom] = useState<GiftItem[]>([]);
  const [cloudConnected] = useState(true);
  const [loading, setLoading] = useState(true);
  const [filterCat, setFilterCat] = useState<'all' | GiftCategory>('all');

  // Create New Gift State
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<GiftCategory>('cp');
  const [newCost, setNewCost] = useState('50000');
  const [newEmoji, setNewEmoji] = useState('🎁');
  const [newDesc, setNewDesc] = useState('');
  const [newMediaUrl, setNewMediaUrl] = useState('');
  const [newThumbnailUrl, setNewThumbnailUrl] = useState('');
  const [uploadingNewMedia, setUploadingNewMedia] = useState(false);
  const [creating, setCreating] = useState(false);
  const newMediaInputRef = useRef<HTMLInputElement | null>(null);

  // Edit Existing Gift Modal
  const [editingGift, setEditingGift] = useState<GiftItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editCost, setEditCost] = useState('0');
  const [editCategory, setEditCategory] = useState<GiftCategory>('classic');
  const [editEmoji, setEditEmoji] = useState('🎁');
  const [editDesc, setEditDesc] = useState('');
  const [editMediaUrl, setEditMediaUrl] = useState('');
  const [editThumbnailUrl, setEditThumbnailUrl] = useState('');
  const [editEnabled, setEditEnabled] = useState(true);
  const [uploadingEditMedia, setUploadingEditMedia] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const editMediaInputRef = useRef<HTMLInputElement | null>(null);

  // Owner Backup & Recovery State
  const [backups, setBackups] = useState<CloudGiftBackupRecord[]>([]);
  const [backupNote, setBackupNote] = useState('Before app update backup');
  const [backingUp, setBackingUp] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const restoreFileInputRef = useRef<HTMLInputElement | null>(null);

  // Owner Gift Admin Permissions State
  const [giftAdmins, setGiftAdmins] = useState<GiftAdminCandidate[]>([]);
  const [adminSearch, setAdminSearch] = useState('');
  const [updatingAdminId, setUpdatingAdminId] = useState<string | null>(null);

  const loadGifts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchControlGiftsApi();
      setBuiltIn(res.builtIn || []);
      setCustom(res.custom || []);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load gift catalog.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  const loadBackupsAndAdmins = useCallback(async () => {
    if (!isOwner) return;
    try {
      const res = await fetchGiftAdminsApi();
      setGiftAdmins(res.admins || []);
    } catch {
      // non-fatal if not owner
    }
  }, [isOwner]);

  useEffect(() => {
    loadGifts();
    loadBackupsAndAdmins();
  }, [loadGifts, loadBackupsAndAdmins]);

  const handleSyncAllToCloud = async () => {
    if (!isOwner) {
      onNotify('Only the Owner account can sync gifts across the server catalog.');
      return;
    }
    setBackingUp(true);
    try {
      const combined = [...custom, ...builtIn];
      await syncCloudGiftsToServerApi(combined);
      onNotify(`Synced ${combined.length} gifts to permanent storage!`);
      loadGifts();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gift sync failed.');
    } finally {
      setBackingUp(false);
    }
  };

  const uploadGiftMediaFromFile = async (file: File) => {
    return uploadGiftMedia(file);
  };

  const handleUploadNewMedia = async (file: File) => {
    setUploadingNewMedia(true);
    try {
      const uploaded = await uploadGiftMediaFromFile(file);
      if (uploaded.mediaType === 'video') {
        setNewMediaUrl(uploaded.mediaUrl);
      } else {
        setNewThumbnailUrl(uploaded.mediaUrl);
      }
      onNotify('Gift media uploaded. Publish the gift to save it to the catalog.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to upload gift media.');
    } finally {
      setUploadingNewMedia(false);
    }
  };

  const handleCreateGift = async (e: React.FormEvent) => {
    e.preventDefault();
    const costNum = Math.max(100, Math.round(Number(newCost) || 1000));
    const trimmedUrl = newMediaUrl.trim();
    setCreating(true);
    try {
      validateDirectMediaUrl(trimmedUrl);
      const isImageUrl = isImageMediaUrl(trimmedUrl);
      const resolvedType: 'video' | 'image' | 'emoji' = trimmedUrl
        ? isImageUrl ? 'image' : 'video'
        : newThumbnailUrl ? 'image' : 'emoji';
      const mediaUrl = trimmedUrl || newThumbnailUrl || null;

      const res = await createCustomGift({
        name: newName.trim(),
        category: newCategory,
        cost: costNum,
        emoji: newEmoji.trim() || '🎁',
        description: newDesc.trim() || `${newName.trim()} Royal Gift`,
        mediaUrl,
        thumbnailUrl: trimmedUrl ? newThumbnailUrl || null : null,
        mediaType: resolvedType,
      });

      onNotify(`Published "${res.gift.name}" to all voice rooms!`);
      setNewName('');
      setNewDesc('');
      setNewMediaUrl('');
      setNewThumbnailUrl('');
      loadGifts();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create gift.');
    } finally {
      setCreating(false);
    }
  };

  const openEditor = (gift: GiftItem) => {
    setEditingGift(gift);
    setEditName(gift.name);
    setEditCost(String(gift.cost));
    setEditCategory(gift.category);
    setEditEmoji(gift.emoji || '🎁');
    setEditDesc(gift.description || '');
    const inlineImage = gift.mediaType === 'image' && gift.videoUrl?.startsWith('data:image/');
    setEditMediaUrl(inlineImage ? '' : gift.videoUrl || '');
    setEditThumbnailUrl(gift.thumbnailUrl || (inlineImage ? gift.videoUrl || '' : ''));
    setEditEnabled(gift.enabled !== false);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGift) return;
    const trimmedUrl = editMediaUrl.trim();
    const isImageUrl = isImageMediaUrl(trimmedUrl);
    const resolvedType: 'video' | 'image' | 'emoji' = trimmedUrl
      ? isImageUrl ? 'image' : 'video'
      : editThumbnailUrl ? 'image' : 'emoji';
    const mediaUrl = trimmedUrl || editThumbnailUrl || null;

    setSavingEdit(true);
    try {
      validateDirectMediaUrl(trimmedUrl);
      await updateControlGiftApi(editingGift.id, {
        name: editName.trim(),
        cost: Math.max(100, Math.round(Number(editCost) || 100)),
        category: editCategory,
        emoji: editEmoji.trim() || '🎁',
        description: editDesc.trim(),
        videoUrl: mediaUrl,
        thumbnailUrl: trimmedUrl ? editThumbnailUrl || null : null,
        mediaType: resolvedType,
        enabled: editEnabled,
      });

      onNotify(`Updated gift "${editName.trim()}" across all rooms!`);
      setEditingGift(null);
      loadGifts();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update gift.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleQuickToggle = async (gift: GiftItem) => {
    const nextEnabled = gift.enabled === false;
    try {
      await updateControlGiftApi(gift.id, { enabled: nextEnabled });
      onNotify(`${nextEnabled ? 'Enabled' : 'Disabled'} "${gift.name}".`);
      loadGifts();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to toggle gift.');
    }
  };

  const handleCreateBackup = async () => {
    if (!isOwner) return;
    setBackingUp(true);
    try {
      const data = await exportGiftsBackupApi();
      const all = [...(data.custom || []), ...(data.builtIn || [])];
      const snapshot: CloudGiftBackupRecord = {
        id: `snap_${Date.now()}`,
        note: backupNote || 'Owner Gift Backup',
        giftCount: all.length,
        gifts: all,
      };
      setBackups((prev) => [snapshot, ...prev].slice(0, 10));
      onNotify(`Created backup snapshot (${all.length} gifts). Use Export JSON to download.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create backup snapshot.');
    } finally {
      setBackingUp(false);
    }
  };

  const handleExportJson = async () => {
    try {
      const data = await exportGiftsBackupApi();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `royal-jutt-gifts-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify(`Exported ${data.custom.length + data.builtIn.length} gifts to JSON backup file.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to export backup.');
    }
  };

  const handleRestoreGiftsList = async (giftsToRestore: GiftItem[]) => {
    if (!giftsToRestore.length) {
      onNotify('No gifts found in that backup.');
      return;
    }
    setRestoring(true);
    try {
      const res = await restoreGiftsBackupApi(giftsToRestore);
      onNotify(`Restored ${res.restored} gifts safely without deleting newer gifts!`);
      loadGifts();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to restore gifts.');
    } finally {
      setRestoring(false);
    }
  };

  const handleImportJsonFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { custom?: GiftItem[]; builtIn?: GiftItem[]; gifts?: GiftItem[] };
      const combined = Array.isArray(parsed.gifts)
        ? parsed.gifts
        : [...(parsed.custom || []), ...(parsed.builtIn || [])];
      await handleRestoreGiftsList(combined);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid backup JSON file.');
    }
  };

  const handleToggleGiftAdmin = async (candidate: GiftAdminCandidate) => {
    if (!isOwner || candidate.isOwner) return;
    const nextAllow = !candidate.explicitGiftPerm;
    setUpdatingAdminId(candidate.id);
    try {
      await setGiftAdminApi(candidate.id, nextAllow);
      onNotify(
        nextAllow
          ? `Granted gift management permission to ${candidate.displayName}.`
          : `Revoked gift management permission from ${candidate.displayName}.`
      );
      await loadBackupsAndAdmins();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update admin permission.');
    } finally {
      setUpdatingAdminId(null);
    }
  };

  const allGifts = [...custom, ...builtIn].filter((g) => filterCat === 'all' || g.category === filterCat);
  const filteredAdmins = giftAdmins.filter((a) => {
    const q = adminSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      a.displayName.toLowerCase().includes(q) ||
      a.username.toLowerCase().includes(q) ||
      a.email.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Permanent Cloud Storage Banner */}
      <section className="p-4 rounded-2xl bg-gradient-to-r from-[#1A0D36] to-[#120A24] border border-[#D4AF37]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
            <CloudCheck className="w-5 h-5 text-[#F3CF65]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-bold text-[#F3CF65]">
                Owner Gift Vault · Permanent Cloud Protection
              </h2>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                  cloudConnected
                    ? 'bg-emerald-950/80 border border-emerald-500/40 text-emerald-300'
                    : 'bg-amber-950/80 border border-amber-500/40 text-amber-200'
                }`}
              >
                {cloudConnected ? 'R2 + D1 Active' : 'Offline'}
              </span>
            </div>
            <p className="text-xs text-[#A89EC0] mt-0.5">
              {isOwner
                ? `Verified Owner (${actor.email}) has full gift control, backups, and admin permission authority.`
                : 'Authorized Gift Admin access granted by Owner. You can manage gifts; only the Owner can grant admin roles or backups.'}
            </p>
          </div>
        </div>
        {cloudConnected && (
          <button
            type="button"
            disabled={backingUp}
            onClick={() => void handleSyncAllToCloud()}
            className="min-h-[40px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${backingUp ? 'animate-spin' : ''}`} />
            Sync All to Cloud
          </button>
        )}
      </section>

      {/* Upload & Create New Gift */}
      <form
        onSubmit={handleCreateGift}
        className="p-5 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/30 space-y-4"
      >
        <div className="flex items-center gap-2">
          <GiftIcon className="w-5 h-5 text-[#F3CF65]" />
          <div>
            <h2 className="font-display text-lg font-bold text-[#F3CF65]">Add New Normal or Video Gift</h2>
            <p className="text-xs text-[#A89EC0]">
              Upload a compressed image/thumbnail or paste a direct video/GIF URL.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] text-[#B6ACC8] mb-1">Gift Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={40}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Royal Falcon Show"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#B6ACC8] mb-1">Coin Price</label>
            <input
              type="number"
              required
              min={100}
              step={1000}
              value={newCost}
              onChange={(e) => setNewCost(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-[#F3CF65]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#B6ACC8] mb-1">Category</label>
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as GiftCategory)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
            >
              {GIFT_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-[#B6ACC8] mb-1">Fallback Emoji</label>
            <input
              type="text"
              maxLength={8}
              value={newEmoji}
              onChange={(e) => setNewEmoji(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-sm text-center text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            maxLength={100}
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Short gift description..."
            className="min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
          />
          <input
            type="text"
            value={newMediaUrl}
            onChange={(e) => setNewMediaUrl(e.target.value)}
            placeholder="Direct HTTPS video/GIF URL (optional)"
            className="min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={newMediaInputRef}
            type="file"
            accept="image/*,video/mp4,video/webm,video/quicktime"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void handleUploadNewMedia(file);
            }}
          />
          <button
            type="button"
            disabled={uploadingNewMedia}
            onClick={() => newMediaInputRef.current?.click()}
            className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            {uploadingNewMedia
              ? 'Uploading...'
              : newThumbnailUrl
                ? 'Image / GIF Ready'
                : 'Choose Image / Video / GIF'}
          </button>
          <button
            type="submit"
            disabled={creating}
            className="min-h-[42px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {creating ? 'Publishing...' : 'Publish Gift'}
          </button>
        </div>
      </form>

      {/* Gift Catalog List */}
      <section className="p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-white">
            All Gifts Catalog ({allGifts.length})
          </h3>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#09080D] border border-white/10 overflow-x-auto">
            {[{ id: 'all', label: 'All' }, ...GIFT_CATEGORIES].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setFilterCat(cat.id as 'all' | GiftCategory)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
                  filterCat === cat.id ? 'bg-[#7C3AED] text-white' : 'text-[#A89EC0] hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-[#A89EC0] py-6 text-center">Loading gift catalog...</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[560px] overflow-y-auto pr-1">
            {allGifts.map((gift) => {
              const isDisabled = gift.enabled === false;
              const isCustom = Boolean(gift.creatorId) && !gift.isBuiltIn;
              const previewImg = gift.thumbnailUrl || (gift.mediaType === 'image' ? gift.videoUrl : null);

              return (
                <div
                  key={gift.id}
                  className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 ${
                    isDisabled
                      ? 'bg-rose-950/15 border-rose-500/35 opacity-75'
                      : 'bg-[#0B0912] border-white/10'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-14 h-14 rounded-xl bg-[#1A0D36] border border-[#D4AF37]/35 overflow-hidden flex items-center justify-center shrink-0">
                      {previewImg ? (
                        <img src={previewImg} alt={gift.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-2xl">{gift.emoji}</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-sm font-bold text-white truncate">{gift.name}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                            isCustom ? 'bg-[#7C3AED]/30 text-[#C4B5FD]' : 'bg-white/10 text-[#D6CEE8]'
                          }`}
                        >
                          {isCustom ? 'Custom' : 'Built-In'}
                        </span>
                      </div>
                      <div className="text-xs font-mono-num text-[#F3CF65] font-bold flex items-center gap-1 mt-0.5">
                        <Coins className="w-3 h-3" /> {gift.cost.toLocaleString()} · {gift.category.toUpperCase()}
                      </div>
                      <p className="text-[11px] text-[#9C92B6] truncate mt-0.5">{gift.description}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                    <button
                      type="button"
                      onClick={() => openEditor(gift)}
                      className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/30 border border-[#D4AF37]/40 text-[#F3CF65] text-xs font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleQuickToggle(gift)}
                      className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1 ${
                        isDisabled
                          ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                          : 'bg-amber-950/50 border-amber-500/40 text-amber-200'
                      }`}
                    >
                      {isDisabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      {isDisabled ? 'Enable' : 'Disable'}
                    </button>
                    {isCustom && (
                      <button
                        type="button"
                        onClick={() =>
                          onRequestConfirm({
                            title: `Delete "${gift.name}"?`,
                            message: 'This gift will be removed from the live catalog across all rooms.',
                            confirmLabel: 'Delete Gift',
                            destructive: true,
                            onConfirm: async () => {
                              await deleteCustomGift(gift.id);
                              setCustom((prev) => prev.filter((g) => g.id !== gift.id));
                              onNotify(`Deleted gift "${gift.name}".`);
                              loadGifts();
                              loadBackupsAndAdmins();
                            },
                          })
                        }
                        className="min-h-[36px] px-2.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs"
                        aria-label={`Delete ${gift.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Owner-Only Backup & Recovery */}
      {isOwner && (
        <section className="p-5 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/25 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ArchiveRestore className="w-5 h-5 text-[#F3CF65]" />
              <div>
                <h3 className="font-display text-lg font-bold text-[#F3CF65]">Backup &amp; Recovery Protection</h3>
                <p className="text-xs text-[#A89EC0]">
                  Create snapshots or download JSON backups from D1. Restoring never deletes newer gifts.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleExportJson()}
                className="min-h-[38px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Export JSON
              </button>
              <input
                ref={restoreFileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void handleImportJsonFile(file);
                }}
              />
              <button
                type="button"
                disabled={restoring}
                onClick={() => restoreFileInputRef.current?.click()}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-xs font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" /> Restore JSON
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={backupNote}
              onChange={(e) => setBackupNote(e.target.value)}
              maxLength={120}
              placeholder="Backup snapshot note..."
              className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
            />
            <button
              type="button"
              disabled={backingUp}
              onClick={() => void handleCreateBackup()}
              className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold shrink-0 disabled:opacity-50"
            >
              {backingUp ? 'Saving...' : 'Create Cloud Backup'}
            </button>
          </div>

          {backups.length > 0 && (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {backups.map((b) => (
                <div
                  key={b.id}
                  className="p-3 rounded-xl bg-[#0B0912] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{b.note}</div>
                    <div className="text-[11px] text-[#9C92B6]">
                      {b.giftCount} gifts · Snapshot {b.id.slice(0, 22)}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={restoring}
                    onClick={() => void handleRestoreGiftsList(b.gifts as GiftItem[])}
                    className="min-h-[34px] px-3 rounded-lg bg-[#D4AF37]/20 hover:bg-[#D4AF37]/35 border border-[#D4AF37]/40 text-[#F3CF65] text-xs font-bold shrink-0 disabled:opacity-50"
                  >
                    Safe Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Owner-Only Gift Admin Permissions */}
      {isOwner && (
        <section className="p-5 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/25 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#F3CF65]" />
              <div>
                <h3 className="font-display text-lg font-bold text-[#F3CF65]">Gift Admin Permissions</h3>
                <p className="text-xs text-[#A89EC0]">
                  Only the verified Owner can grant or revoke gift-management authority for selected admins.
                </p>
              </div>
            </div>
            <div className="relative sm:w-56">
              <Search className="w-4 h-4 text-[#8E83A8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={adminSearch}
                onChange={(e) => setAdminSearch(e.target.value)}
                placeholder="Search user or email..."
                className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
              />
            </div>
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {filteredAdmins.map((candidate) => (
              <div
                key={candidate.id}
                className="p-3 rounded-xl bg-[#0B0912] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-white">{candidate.displayName}</span>
                    <span className="text-[11px] text-[#9C92B6]">@{candidate.username}</span>
                    <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-bold uppercase text-[#D6CEE8]">
                      {ROLE_LABELS[candidate.role]}
                    </span>
                    {candidate.isOwner && (
                      <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/25 border border-[#D4AF37]/50 text-[9px] font-bold uppercase text-[#F3CF65] inline-flex items-center gap-1">
                        <Crown className="w-2.5 h-2.5" /> Owner (Locked)
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#8E83A8] truncate">{candidate.email}</div>
                </div>

                {!candidate.isOwner && (
                  <button
                    type="button"
                    disabled={updatingAdminId === candidate.id}
                    onClick={() => void handleToggleGiftAdmin(candidate)}
                    className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors disabled:opacity-50 ${
                      candidate.explicitGiftPerm
                        ? 'bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200'
                        : 'bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-500/40 text-emerald-200'
                    }`}
                  >
                    {candidate.explicitGiftPerm ? (
                      <>
                        <UserX className="w-3.5 h-3.5" /> Revoke Gift Access
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-3.5 h-3.5" /> Grant Gift Access
                      </>
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Edit Gift Modal */}
      {editingGift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-2xl bg-[#130F1F] border border-[#D4AF37]/45 p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#F3CF65]">
                Edit Gift · {editingGift.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingGift(null)}
                className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#B6ACC8] mb-1">Gift Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#B6ACC8] mb-1">Coin Price</label>
                <input
                  type="number"
                  required
                  min={100}
                  step={100}
                  value={editCost}
                  onChange={(e) => setEditCost(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-[#F3CF65]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#B6ACC8] mb-1">Category</label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as GiftCategory)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                >
                  {GIFT_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#B6ACC8] mb-1">Emoji</label>
                <input
                  type="text"
                  value={editEmoji}
                  onChange={(e) => setEditEmoji(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-sm text-center text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#B6ACC8] mb-1">Description</label>
              <input
                type="text"
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] text-[#B6ACC8]">Gift Video / Image Media</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={editMediaUrl}
                  onChange={(e) => setEditMediaUrl(e.target.value)}
                  placeholder="Direct HTTPS video/GIF URL (optional)"
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                />
                <input
                  ref={editMediaInputRef}
                  type="file"
                  accept="image/*,video/mp4,video/webm,video/quicktime"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setUploadingEditMedia(true);
                    try {
                      const uploaded = await uploadGiftMediaFromFile(file);
                      if (uploaded.mediaType === 'video') {
                        setEditMediaUrl(uploaded.mediaUrl);
                      } else {
                        setEditThumbnailUrl(uploaded.mediaUrl);
                      }
                      onNotify('Gift media uploaded. Save changes to update the catalog.');
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Unable to upload media.');
                    } finally {
                      setUploadingEditMedia(false);
                    }
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingEditMedia}
                  onClick={() => editMediaInputRef.current?.click()}
                  className="min-h-[40px] px-3 rounded-xl bg-[#7C3AED] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  {uploadingEditMedia ? '...' : 'Upload Media'}
                </button>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer">
              <input
                type="checkbox"
                checked={editEnabled}
                onChange={(e) => setEditEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#D4AF37]"
              />
              Visible &amp; Sendable in Voice Rooms
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingGift(null)}
                className="min-h-[42px] px-4 rounded-xl bg-white/5 text-xs font-semibold text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="min-h-[42px] px-5 rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
