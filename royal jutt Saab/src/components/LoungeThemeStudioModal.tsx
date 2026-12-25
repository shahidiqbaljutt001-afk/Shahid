import React, { useRef, useState } from 'react';
import { Check, ImagePlus, Lock, Palette, Trash2, X } from 'lucide-react';
import { unlockDecorationApi, uploadRoomThemeApi } from '../services/api';
import {
  DECORATION_CATALOG,
  isDecorationUnlockedForUser,
  type DecorationItem,
} from '../shared/decorations';
import type { RoomSummary, RoomThemeId, UserProfile } from '../shared/types';
import { RoomThemeBackdrop } from './RoomThemeBackdrop';

interface LoungeThemeStudioModalProps {
  open: boolean;
  room: RoomSummary;
  activeThemeId: RoomThemeId;
  user: UserProfile;
  onClose: () => void;
  onApplyTheme: (themeId: RoomThemeId) => void;
  onClearCustomBg: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onNotify: (msg: string) => void;
}

type StudioFilter = 'all' | 'velvet' | 'custom';

export const LoungeThemeStudioModal: React.FC<LoungeThemeStudioModalProps> = ({
  open,
  room,
  activeThemeId,
  user,
  onClose,
  onApplyTheme,
  onClearCustomBg,
  onUserUpdated,
  onNotify,
}) => {
  const [filter, setFilter] = useState<StudioFilter>('all');
  const [busyThemeId, setBusyThemeId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const roomThemes = DECORATION_CATALOG.filter((d) => d.category === 'room_bg');
  const filteredThemes =
    filter === 'velvet' ? roomThemes.filter((t) => Boolean(t.isAnimated)) : roomThemes;

  const activeThemeMeta = roomThemes.find((t) => t.id === activeThemeId);

  const handleSelectTheme = async (theme: DecorationItem, unlocked: boolean) => {
    if (unlocked) {
      onApplyTheme(theme.id as RoomThemeId);
      onNotify(`Applied "${theme.name}" to ${room.name}.`);
      return;
    }

    setBusyThemeId(theme.id);
    try {
      const res = await unlockDecorationApi('room_bg', theme.id, true);
      onUserUpdated(res.user);
      onApplyTheme(theme.id as RoomThemeId);
      onNotify(`Unlocked & applied "${theme.name}"!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to unlock room theme.');
    } finally {
      setBusyThemeId(null);
    }
  };

  const optimizeWallpaperIfHuge = async (file: File): Promise<File> => {
    // Preserve animated GIFs and regular files untouched
    if (file.type === 'image/gif' || file.size <= 4 * 1024 * 1024) {
      return file;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const maxDim = 1920;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const targetW = Math.max(1, Math.round(bitmap.width * scale));
      const targetH = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        bitmap.close();
        return file;
      }
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);
      bitmap.close();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.88)
      );
      if (!blob || blob.size === 0 || blob.size >= file.size) return file;
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'room-theme';
      return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
    } catch {
      return file;
    }
  };

  const handleUploadCustomBg = async (file: File) => {
    setUploading(true);
    try {
      const prepared = await optimizeWallpaperIfHuge(file);
      await uploadRoomThemeApi(room.id, prepared);
      onNotify('Custom lounge background applied live for everyone!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to upload custom background.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[72] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#130E22] border border-[#D4AF37]/35 shadow-2xl pb-safe">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 bg-[#130E22]/95 backdrop-blur-md border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <Palette className="w-5 h-5 text-[#F3CF65] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-lg font-bold text-[#F3CF65] leading-tight">
                Lounge Themes &amp; Velvet Gradients
              </h2>
              <p className="text-[11px] text-[#B6ACC8] truncate">
                Customize backdrop for {room.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lounge theme studio"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#B6ACC8] hover:text-white hover:bg-white/5 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Live Stage Preview */}
          <div className="relative h-28 rounded-2xl overflow-hidden border border-[#D4AF37]/40">
            <RoomThemeBackdrop
              themeId={activeThemeId}
              customBgUrl={room.customBgUrl}
              preview
            />
            <div className="relative z-10 h-full px-4 py-3 flex flex-col justify-between bg-gradient-to-t from-black/70 via-black/25 to-transparent">
              <div className="text-[11px] text-[#E9D5FF] font-medium">
                Live Stage Preview
              </div>
              <div className="flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">
                    {room.customBgUrl ? 'Custom Lounge Wallpaper' : activeThemeMeta?.name || 'Royal Magenta Lounge'}
                  </div>
                  <div className="text-[11px] text-[#F3CF65]/90 truncate">
                    {room.customBgUrl
                      ? 'Uploaded Background · Active'
                      : `${activeThemeMeta?.isAnimated ? 'Animated Velvet Gradient' : 'Classic Stage'} · Active`}
                  </div>
                </div>
                {room.customBgUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearCustomBg();
                      onNotify('Switched back to gradient theme.');
                    }}
                    className="min-h-[36px] px-3 rounded-xl bg-black/60 hover:bg-black/80 border border-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-300" />
                    Remove Photo
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0B0814] border border-white/10">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                filter === 'all' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#C4B5FD] hover:text-white'
              }`}
            >
              All Themes
            </button>
            <button
              type="button"
              onClick={() => setFilter('velvet')}
              className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                filter === 'velvet' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#C4B5FD] hover:text-white'
              }`}
            >
              Animated Velvet
            </button>
            <button
              type="button"
              onClick={() => setFilter('custom')}
              className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                filter === 'custom' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#C4B5FD] hover:text-white'
              }`}
            >
              Custom Photo
            </button>
          </div>

          {filter === 'custom' ? (
            <div className="p-5 rounded-2xl bg-[#0B0814] border border-white/10 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-white">Upload Custom Lounge Background</h3>
                <p className="text-xs text-[#A89EC0] mt-1">
                  Room owners and VIP members can set any JPG, PNG, WebP, or GIF background photo with unlimited MB file size for everyone in the lounge.
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void handleUploadCustomBg(file);
                }}
              />

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap"
                >
                  <ImagePlus className="w-4 h-4" />
                  {uploading ? 'Uploading Wallpaper...' : 'Choose Gallery Photo'}
                </button>
                {room.customBgUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearCustomBg();
                      onNotify('Custom wallpaper removed.');
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-rose-950/60 hover:bg-rose-900/60 border border-rose-500/40 text-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Trash2 className="w-4 h-4" />
                    Clear Photo
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredThemes.map((theme) => {
                const unlocked = isDecorationUnlockedForUser(
                  theme,
                  user.unlockedDecorations || [],
                  user.vipTier,
                  user.role
                );
                const isSelected = !room.customBgUrl && activeThemeId === theme.id;
                const isBusy = busyThemeId === theme.id;

                return (
                  <div
                    key={theme.id}
                    className={`rounded-2xl overflow-hidden border transition-colors bg-[#0B0814] flex flex-col justify-between ${
                      isSelected
                        ? 'border-[#D4AF37] shadow-[0_0_20px_rgba(212,175,55,0.2)]'
                        : 'border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="relative h-24 overflow-hidden">
                      <RoomThemeBackdrop themeId={theme.id} preview />
                      <div className="relative z-10 h-full p-3 flex flex-col justify-end bg-gradient-to-t from-black/75 via-black/20 to-transparent">
                        <div className="text-xs font-bold text-white truncate">{theme.name}</div>
                        <div className="text-[11px] text-[#E9D5FF]/90 truncate">
                          {theme.isAnimated ? 'Animated Velvet' : 'Classic Stage'} ·{' '}
                          {theme.vipIncluded
                            ? `${theme.vipIncluded.toUpperCase()} Included`
                            : theme.cost === 0
                              ? 'Free'
                              : `${theme.cost.toLocaleString()} Coins`}
                        </div>
                      </div>
                    </div>

                    <div className="p-3 flex items-center justify-between gap-2">
                      <p className="text-[11px] text-[#A89EC0] line-clamp-1">{theme.description}</p>
                      <button
                        type="button"
                        disabled={isBusy || isSelected}
                        onClick={() => void handleSelectTheme(theme, unlocked)}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-75 ${
                          isSelected
                            ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                            : unlocked
                              ? 'bg-[#7C3AED] hover:bg-[#9333EA] text-white'
                              : 'bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D]'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Active
                          </>
                        ) : unlocked ? (
                          'Apply'
                        ) : (
                          <>
                            <Lock className="w-3 h-3" />
                            {isBusy ? 'Unlocking...' : 'Unlock'}
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
