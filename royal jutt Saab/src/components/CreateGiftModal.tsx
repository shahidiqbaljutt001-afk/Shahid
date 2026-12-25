import React, { useEffect, useRef, useState } from 'react';
import { Film, Sparkles, Upload, X } from 'lucide-react';
import { createCustomGift, uploadGiftMedia } from '../services/api';
import { mediaContentType } from '../services/mediaUtils';
import type { GiftCategory, GiftItem } from '../shared/types';

interface CreateGiftModalProps {
  recipientName: string;
  onClose: () => void;
  onCreated: (gift: GiftItem, sendImmediately: boolean) => void;
  onNotify: (msg: string) => void;
}

const EMOJI_CHOICES = ['🎬', '💞', '👑', '🎰', '💎', '🌹', '🔥', '🐉'];
const COST_PRESETS = [1000, 3000, 10000, 20_000_000, 50_000_000, 100_000_000];

export const CreateGiftModal: React.FC<CreateGiftModalProps> = ({
  recipientName,
  onClose,
  onCreated,
  onNotify,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<GiftCategory>('cp');
  const [cost, setCost] = useState(500);
  const [emoji, setEmoji] = useState('💞');
  const [description, setDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [animationUrl, setAnimationUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const contentType = mediaContentType(file);
    if (!contentType.startsWith('image/') && !contentType.startsWith('video/')) {
      onNotify('Choose an image, GIF, or video file.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime'].includes(contentType)) {
      onNotify('Choose a JPG, PNG, WebP, GIF, MP4, WebM, or MOV file.');
      return;
    }
    const maxBytes = 40 * 1024 * 1024;
    if (file.size <= 0 || file.size > maxBytes) {
      onNotify('Gift media must be between 1 byte and 40 MB.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const objUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(objUrl);
    if (!name.trim()) {
      const autoName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 32);
      if (autoName) setName(autoName);
    }
  };

  const submitGift = async (sendImmediately: boolean) => {
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      onNotify('Enter a gift name (at least 2 characters).');
      return;
    }
    if (!Number.isFinite(cost) || cost < 10 || cost > 999_999_999_999) {
      onNotify('Gift cost must be a valid number of 10 coins or higher.');
      return;
    }

    setSubmitting(true);
    try {
      const cleanAnimationUrl = animationUrl.trim();
      if (cleanAnimationUrl) {
        let parsed: URL;
        try {
          parsed = new URL(cleanAnimationUrl);
        } catch {
          throw new Error('Enter a valid direct HTTPS or HTTP video/GIF URL.');
        }
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          throw new Error('Enter a direct HTTPS or HTTP video/GIF URL.');
        }
      }
      const selectedType = selectedFile ? mediaContentType(selectedFile) : '';
      const uploadedMedia = selectedFile && (
        !cleanAnimationUrl || selectedType.startsWith('image/')
      ) ? await uploadGiftMedia(selectedFile) : null;
      const isGifUrl = /\.gif(?:$|[?#])/i.test(cleanAnimationUrl);
      const mediaUrl = cleanAnimationUrl || uploadedMedia?.mediaUrl || null;
      const mediaType: 'video' | 'image' | 'emoji' = cleanAnimationUrl
        ? isGifUrl ? 'image' : 'video'
        : uploadedMedia?.mediaType || 'emoji';

      const defaultDesc =
        category === 'cp'
          ? 'Custom CP Couple Gift'
          : category === 'lucky'
            ? 'Custom Lucky Jackpot Gift (2x-50x)'
            : 'Custom Exclusive Video Gift';

      const res = await createCustomGift({
        name: cleanName,
        category,
        cost: Math.floor(cost),
        emoji,
        description: description.trim() || defaultDesc,
        mediaUrl,
        thumbnailUrl: cleanAnimationUrl && uploadedMedia?.mediaType === 'image' ? uploadedMedia.mediaUrl : null,
        mediaType,
      });
      onCreated(res.gift, sendImmediately);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create gift.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-[#120F1D] border border-[#D4AF37]/35 rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Film className="w-5 h-5 text-[#F3CF65]" />
            <h2 className="font-display text-lg font-bold text-[#F3CF65]">Create Video &amp; Room Gift</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create gift modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#B6ACC8] hover:text-white hover:bg-white/5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Gift Image / Animation URL */}
        <div className="p-3.5 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-white">Gift Image or Animation (Optional)</div>
              <div className="text-[11px] text-[#9C92B6]">Choose an image, animated GIF, MP4/WebM video (up to 40 MB), or paste a direct media URL.</div>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/mp4,video/webm,video/quicktime"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="min-h-[44px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              {selectedFile ? 'Change Media' : 'Choose Image / Video / GIF'}
            </button>
          </div>

          {previewUrl && (
            <div className="relative rounded-xl overflow-hidden bg-black border border-[#D4AF37]/40 max-h-48 flex items-center justify-center">
              {selectedFile && mediaContentType(selectedFile).startsWith('video/') ? (
                <video src={previewUrl} aria-label="Gift video preview" controls muted playsInline className="max-h-48 w-full object-contain" />
              ) : (
                <img src={previewUrl} alt="Gift image preview" className="max-h-48 w-full object-contain" />
              )}
            </div>
          )}
          {animationUrl.trim() && (
            <div className="relative rounded-xl overflow-hidden bg-black border border-[#D4AF37]/40 max-h-48 flex items-center justify-center">
              {/\.gif(?:$|[?#])/i.test(animationUrl.trim()) ? (
                <img src={animationUrl.trim()} alt="Gift animation preview" className="max-h-48 w-full object-contain" />
              ) : (
                <video
                  src={animationUrl.trim()}
                  controls
                  loop
                  muted
                  playsInline
                  className="max-h-48 w-full object-contain"
                />
              )}
            </div>
          )}
          <input
            type="url"
            value={animationUrl}
            onChange={(e) => setAnimationUrl(e.target.value)}
            placeholder="Direct HTTPS video or GIF URL (optional)"
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
          />
        </div>

        {/* Category */}
        <div>
          <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Gift Category</label>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {[
              { id: 'cp', label: 'CP Gift 💞' },
              { id: 'lucky', label: 'Lucky 🎰' },
              { id: 'exclusive', label: 'Exclusive 👑' },
              { id: 'vip', label: 'VIP 💎' },
              { id: 'svip', label: 'SVIP 🦍' },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id as GiftCategory)}
                className={`min-h-[44px] rounded-xl text-xs font-bold border transition-colors ${
                  category === cat.id
                    ? 'bg-[#D4AF37] border-[#F3CF65] text-[#09080D]'
                    : 'bg-[#09080D] border-white/10 text-[#B6ACC8] hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
          {category === 'lucky' && (
            <p className="text-[11px] text-cyan-300 mt-1.5">
              Lucky Gifts include controlled combo Lucky Backup coins (99× unlocks 200K+ backup)!
            </p>
          )}
          {category === 'cp' && (
            <p className="text-[11px] text-rose-300 mt-1.5">
              CP Gifts celebrate duo bonds with +50% bonus Royal XP for both sender &amp; partner!
            </p>
          )}
          {(category === 'vip' || category === 'svip') && (
            <p className="text-[11px] text-[#F3CF65] mt-1.5">
              {category.toUpperCase()} luxury gift — supports 20M, 30M, 50M, 100M+ coin pricing and permanent Gift Bag inventory.
            </p>
          )}
        </div>

        {/* Name & Cost */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Gift Name</label>
            <input
              type="text"
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Royal Fire Entrance"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-sm text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Coin Cost</label>
            <input
              type="number"
              min={10}
              max={999999999999}
              value={cost}
              onChange={(e) => setCost(Number(e.target.value))}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-sm font-mono-num text-[#F3CF65] focus:outline-none focus:border-[#D4AF37]"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {COST_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setCost(preset)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-mono-num border ${
                cost === preset
                  ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                  : 'bg-[#09080D] border-white/10 text-[#B6ACC8]'
              }`}
            >
              {preset.toLocaleString()}
            </button>
          ))}
        </div>

        {/* Icon Emoji */}
        <div>
          <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Gift Badge Icon</label>
          <div className="grid grid-cols-8 gap-1.5">
            {EMOJI_CHOICES.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setEmoji(em)}
                className={`min-h-[40px] rounded-lg text-lg border ${
                  emoji === em ? 'bg-[#D4AF37]/20 border-[#D4AF37]' : 'bg-[#09080D] border-white/10'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Message / Effect Label (Optional)</label>
          <input
            type="text"
            maxLength={100}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Custom greeting when this gift plays in the room"
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={() => submitGift(false)}
            className="min-h-[48px] px-4 rounded-xl bg-[#1E1733] hover:bg-[#7C3AED] text-white text-xs font-bold transition-colors disabled:opacity-50"
          >
            {submitting ? 'Creating...' : 'Save to Room Tray'}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => submitGift(true)}
            className="min-h-[48px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            {submitting ? 'Sending...' : `Create & Send to ${recipientName}`}
          </button>
        </div>
      </div>
    </div>
  );
};
