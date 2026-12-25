import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crown,
  Film,
  Image as ImageIcon,
  Loader2,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import type { GalleryMediaItem, GalleryType, RoomOwnerGalleryRecord, RoomSummary, UserProfile } from '../shared/types';
import {
  deleteGalleryMediaApi,
  fetchRoomGalleryMediaApi,
  fetchRoomGalleriesApi,
  purchaseGalleryAccessApi,
  saveRoomGalleryApi,
  uploadGalleryMediaApi,
} from '../services/api';

interface RoomGalleryModalProps {
  room: RoomSummary;
  user: UserProfile | null;
  onUserUpdated: (user: UserProfile) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const RoomGalleryModal: React.FC<RoomGalleryModalProps> = ({
  room,
  user,
  onUserUpdated,
  onClose,
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [galleries, setGalleries] = useState<RoomOwnerGalleryRecord[]>([]);
  const objectUrlsRef = useRef(new Set<string>());
  const [activeTab, setActiveTab] = useState<string>('all');

  // Create/Edit Gallery State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [galleryTitle, setGalleryTitle] = useState('');
  const [galleryType, setGalleryType] = useState<GalleryType>('vip');
  const [coinPrice, setCoinPrice] = useState('500');
  const [savingGallery, setSavingGallery] = useState(false);

  // Upload state
  const [uploadingGalleryId, setUploadingGalleryId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Lightbox view state
  const [lightboxMedia, setLightboxMedia] = useState<GalleryMediaItem | null>(null);

  // Purchasing state
  const [purchasingId, setPurchasingId] = useState<string | null>(null);

  const isOwnerOrAdmin = Boolean(
    user && (user.id === room.hostId || user.role === 'super_admin' || user.role === 'admin' || user.isOwner)
  );

  const loadGalleries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchRoomGalleriesApi(room.id);
      setGalleries(res.galleries || []);
      if (res.galleries?.length > 0) {
        setActiveTab((currentTab) => currentTab === 'all' ? res.galleries[0].id : currentTab);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load room galleries.');
    } finally {
      setLoading(false);
    }
  }, [room.id, onNotify]);

  useEffect(() => {
    void loadGalleries();
  }, [loadGalleries]);

  useEffect(() => {
    const currentUrls = new Set(
      galleries.flatMap((gallery) => gallery.items.map((item) => item.mediaUrl))
    );
    objectUrlsRef.current.forEach((url) => {
      if (!currentUrls.has(url)) URL.revokeObjectURL(url);
    });
    objectUrlsRef.current = currentUrls;
  }, [galleries]);

  useEffect(() => () => {
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const handleSaveGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!galleryTitle.trim()) return;
    setSavingGallery(true);
    try {
      const priceNum = Math.max(0, Math.floor(Number(coinPrice) || 0));
      const res = await saveRoomGalleryApi(room.id, {
        title: galleryTitle.trim(),
        galleryType,
        coinPrice: galleryType === 'standard' ? 0 : priceNum,
      });
      setGalleries(res.galleries);
      setShowCreateModal(false);
      setGalleryTitle('');
      setGalleryType('vip');
      setCoinPrice('500');
      setActiveTab(res.gallery.id);
      onNotify('Room gallery created successfully.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create gallery.');
    } finally {
      setSavingGallery(false);
    }
  };

  const handlePhoneGalleryUpload = async (galleryId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingGalleryId(galleryId);
    setUploadProgress(10);

    try {
      let updatedGalleries = galleries;
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setUploadProgress(Math.round(((i + 1) / files.length) * 85));
        const res = await uploadGalleryMediaApi(room.id, galleryId, file);
        updatedGalleries = res.galleries;
      }
      setGalleries(updatedGalleries);
      setUploadProgress(100);
      onNotify(`Successfully uploaded ${files.length} media item(s) from phone gallery!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to upload media files.');
    } finally {
      setUploadingGalleryId(null);
      setUploadProgress(0);
      e.target.value = '';
    }
  };

  const handleDeleteMedia = async (mediaId: string) => {
    if (!window.confirm('Are you sure you want to delete this media item?')) return;
    try {
      const res = await deleteGalleryMediaApi(room.id, mediaId);
      setGalleries(res.galleries);
      onNotify('Media item deleted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete media.');
    }
  };

  const handleUnlockGallery = async (gallery: RoomOwnerGalleryRecord) => {
    if (!user) {
      onNotify('Please sign in to unlock gallery access.');
      return;
    }
    if (user.coins < gallery.coinPrice) {
      onNotify(`Insufficient coins. You need ${gallery.coinPrice.toLocaleString()} coins.`);
      return;
    }
    setPurchasingId(gallery.id);
    try {
      const res = await purchaseGalleryAccessApi(room.id, gallery.id);
      onUserUpdated(res.user);
      await loadGalleries();
      onNotify(`Unlocked "${gallery.title}" for ${gallery.coinPrice.toLocaleString()} coins!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to purchase gallery access.');
    } finally {
      setPurchasingId(null);
    }
  };

  const selectedGallery = galleries.find((g) => g.id === activeTab) || galleries[0];

  useEffect(() => {
    if (!selectedGallery?.isUnlocked || selectedGallery.items.length > 0) return;
    let cancelled = false;
    void fetchRoomGalleryMediaApi(room.id, selectedGallery.id)
      .then((items) => {
        if (cancelled) {
          items.forEach((item) => URL.revokeObjectURL(item.mediaUrl));
          return;
        }
        setGalleries((current) => current.map((gallery) =>
          gallery.id === selectedGallery.id ? { ...gallery, items } : gallery
        ));
      })
      .catch((err: unknown) => {
        if (!cancelled) onNotify(err instanceof Error ? err.message : 'Unable to load gallery media.');
      });
    return () => {
      cancelled = true;
    };
  }, [room.id, selectedGallery?.id, selectedGallery?.isUnlocked, selectedGallery?.items.length, onNotify]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-6 overflow-y-auto">
      <div className="relative w-full max-w-4xl rounded-3xl bg-gradient-to-br from-[#230B47] via-[#15062C] to-[#0B0318] border border-[#D4AF37]/40 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#A855F7]/30 flex items-center justify-between bg-[#190836]/9טה shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#D4AF37] to-[#F59E0B] flex items-center justify-center text-[#09080D] shrink-0 shadow-lg">
              <Crown className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#F3CF65] truncate">
                {room.name} — Room Owner Gallery
              </h2>
              <p className="text-xs text-[#D9C6F8] truncate">
                {isOwnerOrAdmin ? 'Owner Control Mode — Upload & Manage Phone Gallery' : 'Explore VIP & SVIP Gallery'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isOwnerOrAdmin && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F59E0B] hover:brightness-110 text-[#09080D] text-xs font-bold inline-flex items-center gap-1.5 shadow-md"
              >
                <Plus className="w-4 h-4" />
                New Gallery
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-[#A89EC0] hover:text-white flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-8 h-8 text-[#F3CF65] animate-spin" />
              <span className="text-xs text-[#CBB6EB]">Loading room galleries...</span>
            </div>
          ) : galleries.length === 0 ? (
            <div className="py-16 rounded-3xl bg-[#140729]/90 border border-white/10 text-center space-y-4 p-6">
              <Sparkles className="w-10 h-10 text-[#F3CF65] mx-auto" />
              <div className="space-y-1">
                <h3 className="font-display text-lg font-bold text-white">No Galleries Created Yet</h3>
                <p className="text-xs text-[#CBB6EB] max-w-sm mx-auto">
                  {isOwnerOrAdmin
                    ? 'Create separate Standard, VIP, or SVIP galleries and upload photos & videos directly from your phone gallery.'
                    : 'The room owner has not published any photo or video galleries yet.'}
                </p>
              </div>
              {isOwnerOrAdmin && (
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="min-h-[44px] px-5 rounded-xl bg-[#D4AF37] text-[#09080D] font-bold text-xs"
                >
                  Create First Gallery
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Gallery Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {galleries.map((g) => {
                  const active = selectedGallery?.id === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setActiveTab(g.id)}
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 border transition-all ${
                        active
                          ? 'bg-gradient-to-r from-[#A855F7] to-[#EC4899] border-[#F3CF65] text-white shadow-lg'
                          : 'bg-[#180A33] border-white/15 text-[#D9C6F8] hover:text-white'
                      }`}
                    >
                      {g.galleryType === 'svip' ? (
                        <Crown className="w-3.5 h-3.5 text-[#F3CF65]" />
                      ) : g.galleryType === 'vip' ? (
                        <Sparkles className="w-3.5 h-3.5 text-[#C084FC]" />
                      ) : (
                        <ImageIcon className="w-3.5 h-3.5 text-blue-300" />
                      )}
                      <span>{g.title}</span>
                      {g.coinPrice > 0 && !g.isUnlocked && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-mono-num font-bold">
                          {g.coinPrice.toLocaleString()} 🪙
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Selected Gallery Banner & Upload Bar */}
              {selectedGallery && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-gradient-to-r from-[#2D0E5E] to-[#160530] border border-[#D4AF37]/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase ${
                            selectedGallery.galleryType === 'svip'
                              ? 'bg-gradient-to-r from-[#F3CF65] to-[#D4AF37] text-[#09080D]'
                              : selectedGallery.galleryType === 'vip'
                              ? 'bg-[#A855F7] text-white'
                              : 'bg-blue-600 text-white'
                          }`}
                        >
                          {selectedGallery.galleryType.toUpperCase()} Gallery
                        </span>
                        <span className="text-xs text-[#CBB6EB]">
                          {selectedGallery.isUnlocked ? `${selectedGallery.items.length} media item(s)` : 'Paid media'}
                        </span>
                      </div>
                      <h3 className="font-display text-lg sm:text-xl font-bold text-white">
                        {selectedGallery.title}
                      </h3>
                      <div className="text-xs text-[#D9C6F8]">
                        {selectedGallery.coinPrice > 0 ? (
                          <span className="text-amber-300 font-bold">
                            Access Price: {selectedGallery.coinPrice.toLocaleString()} Coins
                          </span>
                        ) : (
                          <span className="text-emerald-300 font-bold">Free Public Gallery</span>
                        )}
                      </div>
                    </div>

                    {/* Owner Phone Gallery Upload Button & Unlock Button */}
                    <div className="flex items-center gap-2.5 shrink-0">
                      {isOwnerOrAdmin && (
                        <div className="relative">
                          <input
                            type="file"
                            accept="image/*,video/*"
                            multiple
                            onChange={(e) => void handlePhoneGalleryUpload(selectedGallery.id, e)}
                            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10"
                            title="Upload from Phone Gallery"
                          />
                          <button
                            type="button"
                            disabled={uploadingGalleryId === selectedGallery.id}
                            className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#F3CF65] to-[#D4AF37] text-[#09080D] font-extrabold text-xs inline-flex items-center gap-2 shadow-lg hover:brightness-110"
                          >
                            {uploadingGalleryId === selectedGallery.id ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Uploading ({uploadProgress}%)</span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-4 h-4" />
                                <span>Upload From Phone Gallery</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {!selectedGallery.isUnlocked && selectedGallery.coinPrice > 0 && (
                        <button
                          type="button"
                          disabled={purchasingId === selectedGallery.id}
                          onClick={() => void handleUnlockGallery(selectedGallery)}
                          className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 text-white font-bold text-xs inline-flex items-center gap-2 shadow-xl"
                        >
                          {purchasingId === selectedGallery.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Lock className="w-4 h-4" />
                          )}
                          <span>Unlock Access ({selectedGallery.coinPrice.toLocaleString()} 🪙)</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Media Grid */}
                  {!selectedGallery.isUnlocked && selectedGallery.coinPrice > 0 ? (
                    <div className="relative rounded-2xl overflow-hidden border border-[#D4AF37]/40 bg-[#120526]/90 p-12 text-center space-y-4">
                      <div className="absolute inset-0 backdrop-blur-xl bg-black/60 flex flex-col items-center justify-center p-6 space-y-3">
                        <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
                          <Lock className="w-7 h-7" />
                        </div>
                        <h4 className="font-display text-lg font-bold text-white">
                          Locked VIP / SVIP Gallery
                        </h4>
                        <p className="text-xs text-[#D9C6F8] max-w-sm">
                          Unlock this gallery to view its exclusive photos and videos.
                        </p>
                        <button
                          type="button"
                          disabled={purchasingId === selectedGallery.id}
                          onClick={() => void handleUnlockGallery(selectedGallery)}
                          className="min-h-[44px] px-6 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F59E0B] text-[#09080D] font-extrabold text-xs inline-flex items-center gap-2 shadow-xl"
                        >
                          <Unlock className="w-4 h-4" />
                          Unlock for {selectedGallery.coinPrice.toLocaleString()} Coins
                        </button>
                      </div>
                    </div>
                  ) : selectedGallery.items.length === 0 ? (
                    <div className="rounded-2xl bg-[#140729]/80 border border-white/10 p-12 text-center space-y-3">
                      <ImageIcon className="w-10 h-10 text-[#C084FC] mx-auto opacity-75" />
                      <p className="text-sm font-bold text-white">This gallery is currently empty</p>
                      <p className="text-xs text-[#CBB6EB]">
                        {isOwnerOrAdmin
                          ? 'Tap "Upload From Phone Gallery" above to add photos and videos.'
                          : 'Check back soon for new media uploads from the room owner.'}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
                      {selectedGallery.items.map((item) => (
                        <div
                          key={item.id}
                          className="group relative aspect-square rounded-2xl overflow-hidden border border-white/15 bg-black/50 shadow-xl"
                        >
                          {item.mediaType === 'video' ? (
                            <div
                              onClick={() => setLightboxMedia(item)}
                              className="w-full h-full cursor-pointer flex items-center justify-center relative bg-black"
                            >
                              <video src={item.mediaUrl} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
                              <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                                <div className="w-10 h-10 rounded-full bg-[#D4AF37] text-[#09080D] flex items-center justify-center shadow-lg">
                                  <Video className="w-5 h-5 fill-current" />
                                </div>
                              </div>
                            </div>
                          ) : (
                            <img
                              src={item.mediaUrl}
                              alt=""
                              onClick={() => setLightboxMedia(item)}
                              className="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform duration-300"
                            />
                          )}

                          {isOwnerOrAdmin && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteMedia(item.id)}
                              aria-label="Delete media item"
                              className="absolute top-2 right-2 w-8 h-8 rounded-xl bg-rose-600/90 hover:bg-rose-700 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Lightbox Modal */}
        {lightboxMedia && (
          <div
            className="fixed inset-0 z-60 bg-black/95 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setLightboxMedia(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl max-h-[90dvh] rounded-2xl overflow-hidden bg-black border border-white/20 shadow-2xl flex flex-col items-center"
            >
              <button
                type="button"
                onClick={() => setLightboxMedia(null)}
                className="absolute top-3 right-3 z-10 w-10 h-10 rounded-xl bg-black/60 text-white hover:bg-black/90 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>

              {lightboxMedia.mediaType === 'video' ? (
                <video src={lightboxMedia.mediaUrl} controls autoPlay className="max-h-[80dvh] max-w-full object-contain" />
              ) : (
                <img src={lightboxMedia.mediaUrl} alt="" className="max-h-[80dvh] max-w-full object-contain" />
              )}
            </div>
          </div>
        )}

        {/* Create Gallery Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 z-60 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl bg-[#180A33] border border-[#D4AF37]/50 p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#F3CF65]">Create New Room Gallery</h3>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="w-8 h-8 rounded-xl bg-white/10 text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveGallery} className="space-y-4">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#D9C6F8]">Gallery Title</span>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={galleryTitle}
                    onChange={(e) => setGalleryTitle(e.target.value)}
                    placeholder="e.g. Royal Evening Highlights"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0F0422] border border-white/15 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#D9C6F8]">Gallery Tier / Type</span>
                  <select
                    value={galleryType}
                    onChange={(e) => setGalleryType(e.target.value as GalleryType)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0F0422] border border-white/15 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                  >
                    <option value="standard">Standard (Free)</option>
                    <option value="vip">VIP Gallery</option>
                    <option value="svip">SVIP Imperial Gallery</option>
                  </select>
                </label>

                {galleryType !== 'standard' && (
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#D9C6F8]">Unlock Price in Coins</span>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      required
                      value={coinPrice}
                      onChange={(e) => setCoinPrice(e.target.value)}
                      placeholder="500"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0F0422] border border-white/15 text-sm text-white font-mono-num focus:outline-none focus:border-[#D4AF37]"
                    />
                  </label>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="min-h-[42px] px-4 rounded-xl bg-white/10 text-white text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingGallery}
                    className="min-h-[42px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {savingGallery && <Loader2 className="w-4 h-4 animate-spin" />}
                    Create Gallery
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
