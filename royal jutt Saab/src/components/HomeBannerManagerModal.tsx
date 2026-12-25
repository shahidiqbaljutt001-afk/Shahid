import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  ImagePlus,
  Link2,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  createHomeBannerApi,
  deleteHomeBannerApi,
  fetchHomeBannersApi,
  updateHomeBannerApi,
  uploadBannerImageApi,
} from '../services/api';
import { compressImageFile } from '../services/mediaUtils';
import type { BannerTargetTab, HomeBanner, UserProfile } from '../shared/types';

interface HomeBannerManagerModalProps {
  open: boolean;
  user: UserProfile;
  onClose: () => void;
  onBannersChanged: (enabledBanners: HomeBanner[]) => void;
  onNotify?: (msg: string) => void;
}

const TARGET_OPTIONS: Array<{ value: BannerTargetTab; label: string }> = [
  { value: 'none', label: 'No Link (Display Only)' },
  { value: 'games', label: 'Open Games' },
  { value: 'rankings', label: 'Open Rankings' },
  { value: 'family', label: 'Open Family Hub' },
  { value: 'bonds', label: 'Open CP / Bonds' },
  { value: 'wallet', label: 'Open Wallet' },
  { value: 'create_room', label: 'Open Create Room' },
];

export const HomeBannerManagerModal: React.FC<HomeBannerManagerModalProps> = ({
  open,
  user,
  onClose,
  onBannersChanged,
  onNotify,
}) => {
  const [banners, setBanners] = useState<HomeBanner[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [imageUrl, setImageUrl] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [showTextOverlay, setShowTextOverlay] = useState(false);
  const [targetTab, setTargetTab] = useState<BannerTargetTab>('none');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const reload = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchHomeBannersApi();
      setBanners(list);
      onBannersChanged(list.filter((b) => b.enabled));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load banners.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      void reload();
    }
  }, [open]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCompressing(true);
    setError(null);
    try {
      const uploaded = await uploadBannerImageApi(file).catch(async () => {
        const compressed = await compressImageFile(file, 1280, 0.8);
        return { imageUrl: compressed };
      });
      setImageUrl(uploaded.imageUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setCompressing(false);
    }
  };

  const handleAddBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrl.trim()) {
      setError('Upload a banner image or paste an https:// image URL.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await createHomeBannerApi({
        imageUrl: imageUrl.trim(),
        title,
        subtitle,
        showTextOverlay,
        targetTab,
        order: banners.length > 0 ? Math.max(...banners.map((b) => b.order)) + 1 : 0,
        enabled: true,
      });
      setImageUrl('');
      setTitle('');
      setSubtitle('');
      setShowTextOverlay(false);
      setTargetTab('none');
      onNotify?.('Banner published live!');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save banner.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleEnabled = async (banner: HomeBanner) => {
    setBusyId(banner.id);
    setError(null);
    try {
      await updateHomeBannerApi(banner.id, { enabled: !banner.enabled });
      onNotify?.(banner.enabled ? 'Banner hidden.' : 'Banner enabled.');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update banner.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= banners.length) return;
    const current = banners[index];
    const swap = banners[targetIdx];
    setBusyId(current.id);
    setError(null);
    try {
      await Promise.all([
        updateHomeBannerApi(current.id, { order: targetIdx }),
        updateHomeBannerApi(swap.id, { order: index }),
      ]);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reorder banners.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (banner: HomeBanner) => {
    setBusyId(banner.id);
    setError(null);
    try {
      await deleteHomeBannerApi(banner.id);
      onNotify?.('Banner deleted.');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete banner.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#160830] border border-[#F3CF65]/40 shadow-2xl overflow-hidden text-white"
      >
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-gradient-to-r from-[#2D0E5E] to-[#1A0836]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/20 border border-[#F3CF65]/50 flex items-center justify-center text-[#F3CF65]">
              <ImagePlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#F3CF65]">
                Home Banner Manager
              </h2>
              <p className="text-[11px] text-[#CBB6EB]">
                Upload &amp; control banners shown on Hot and Mine lobby.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close banner manager"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Add New Banner Form */}
          <form onSubmit={handleAddBanner} className="space-y-3.5 p-4 rounded-2xl bg-[#1E0B3F]/80 border border-white/10">
            <div className="text-xs font-bold uppercase tracking-wider text-[#F3CF65]">
              Add New Banner
            </div>

            {/* Live Preview */}
            <div className="relative w-full h-[140px] sm:h-[168px] rounded-2xl overflow-hidden border border-[#F3CF65]/35 bg-[#0D051F] flex items-center justify-center">
              {imageUrl ? (
                <>
                  <img
                    src={imageUrl}
                    alt="Banner preview"
                    className="w-full h-full object-cover"
                  />
                  {showTextOverlay && (title || subtitle) && (
                    <>
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                      <div className="absolute bottom-3 left-3 right-3">
                        {title && <div className="text-sm font-bold text-[#F3CF65] drop-shadow truncate">{title}</div>}
                        {subtitle && <div className="text-xs text-white/90 truncate">{subtitle}</div>}
                      </div>
                    </>
                  )}
                </>
              ) : (
                <div className="text-center px-4 text-[#A78BFA] space-y-1">
                  <ImagePlus className="w-7 h-7 mx-auto opacity-80" />
                  <p className="text-xs">Recommended wide banner ratio (e.g. 16:7 or 2:1)</p>
                </div>
              )}
            </div>

            {/* Upload or Paste URL */}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                type="button"
                disabled={compressing}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#C026D3] hover:brightness-110 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
              >
                {compressing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {compressing ? 'Optimizing...' : 'Upload Image'}
              </button>
              <div className="relative flex-1">
                <Link2 className="w-4 h-4 text-[#A78BFA] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={imageUrl.startsWith('data:') ? '' : imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder={imageUrl.startsWith('data:') ? 'Image uploaded (ready)' : 'Or paste https:// image URL'}
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#120627] border border-white/15 text-xs text-white placeholder-[#9480C0] focus:outline-none focus:border-[#F3CF65]"
                />
              </div>
            </div>

            {/* Optional Text Overlay & Action Link */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                maxLength={60}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Optional title (e.g. Weekend Event)"
                className="min-h-[40px] px-3 rounded-xl bg-[#120627] border border-white/15 text-xs text-white placeholder-[#9480C0] focus:outline-none focus:border-[#F3CF65]"
              />
              <select
                value={targetTab}
                onChange={(e) => setTargetTab(e.target.value as BannerTargetTab)}
                className="min-h-[40px] px-3 rounded-xl bg-[#120627] border border-white/15 text-xs text-white focus:outline-none focus:border-[#F3CF65]"
              >
                {TARGET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[#160830]">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              maxLength={120}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Optional subtitle"
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#120627] border border-white/15 text-xs text-white placeholder-[#9480C0] focus:outline-none focus:border-[#F3CF65]"
            />

            <label className="flex items-center gap-2 text-xs text-[#D9C6F8] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showTextOverlay}
                onChange={(e) => setShowTextOverlay(e.target.checked)}
                className="rounded accent-[#D4AF37]"
              />
              Show title &amp; subtitle overlay on top of image
            </label>

            <button
              type="submit"
              disabled={submitting || compressing || !imageUrl.trim()}
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F59E0B] hover:brightness-110 text-[#09080D] text-xs font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
              Publish Banner
            </button>
          </form>

          {/* Existing Banners List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#CBB6EB]">
                Live Banners ({banners.length})
              </span>
              {loading && <Loader2 className="w-4 h-4 animate-spin text-[#F3CF65]" />}
            </div>

            {banners.length === 0 && !loading ? (
              <div className="p-5 rounded-2xl bg-white/5 border border-white/10 text-center text-xs text-[#BFA8E2]">
                No custom banners yet. The default ROYAL JUTT banner is currently shown.
              </div>
            ) : (
              <div className="space-y-2.5">
                {banners.map((banner, idx) => (
                  <div
                    key={banner.id}
                    className={`flex items-center gap-3 p-2.5 rounded-2xl border ${
                      banner.enabled
                        ? 'bg-[#1D0B3B] border-[#F3CF65]/30'
                        : 'bg-black/30 border-white/10 opacity-70'
                    }`}
                  >
                    <img
                      src={banner.imageUrl}
                      alt={banner.title || `Banner ${idx + 1}`}
                      className="w-24 h-12 rounded-xl object-cover shrink-0 border border-white/15"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {banner.title || `Custom Banner #${idx + 1}`}
                      </div>
                      <div className="text-[10px] text-[#BFA8E2] truncate">
                        {banner.enabled ? 'Visible' : 'Hidden'} · Action: {TARGET_OPTIONS.find((o) => o.value === banner.targetTab)?.label || 'None'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === banner.id || idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        aria-label="Move up"
                        className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center disabled:opacity-35"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === banner.id || idx === banners.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        aria-label="Move down"
                        className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center disabled:opacity-35"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === banner.id}
                        onClick={() => handleToggleEnabled(banner)}
                        aria-label={banner.enabled ? 'Hide banner' : 'Show banner'}
                        className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#F3CF65]"
                      >
                        {banner.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === banner.id}
                        onClick={() => handleDelete(banner)}
                        aria-label="Delete banner"
                        className="w-8 h-8 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 flex items-center justify-center text-rose-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
