import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  Edit3,
  Eye,
  EyeOff,
  ImagePlus,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import {
  actOnPrivilegeGrantApi,
  assignUserPrivilegeApi,
  createCustomFrameApi,
  deleteCustomFrameApi,
  equipUserFrameApi,
  updateCustomFrameApi,
  uploadCustomFrameMediaApi,
} from '../services/api';
import {
  AVATAR_OPTIONS,
  MEMBERSHIP_LEVEL_LABELS,
  type CustomFrameDefinition,
  type FrameStylePreset,
  type FrameTextFont,
  type FrameTextPosition,
  type MembershipLevel,
  type PublicUser,
  type UserPrivilegeGrant,
  type UserProfile,
} from '../shared/types';
import { AvatarWithFrame } from './AvatarWithFrame';

export interface StudioConfirmAction {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

interface FrameStudioTabProps {
  actor: UserProfile;
  frames: CustomFrameDefinition[];
  grants: UserPrivilegeGrant[];
  users?: PublicUser[];
  canCreateFrames: boolean;
  onReload: () => void;
  onNotify: (msg: string) => void;
  onRequestConfirm: (action: StudioConfirmAction) => void;
}

const STYLE_PRESETS: Array<{ id: FrameStylePreset; label: string; primary: string; secondary: string }> = [
  { id: 'golden', label: 'Golden', primary: '#FDE047', secondary: '#B45309' },
  { id: 'diamond', label: 'Diamond', primary: '#E0F2FE', secondary: '#A855F7' },
  { id: 'neon', label: 'Neon', primary: '#22D3EE', secondary: '#EC4899' },
  { id: 'luxury', label: 'Luxury', primary: '#34D399', secondary: '#FDE047' },
  { id: 'modern', label: 'Modern', primary: '#C4B5FD', secondary: '#7C3AED' },
  { id: 'fashion', label: 'Fashion', primary: '#FB7185', secondary: '#FBBF24' },
  { id: 'floral', label: 'Floral', primary: '#F9A8D4', secondary: '#F43F5E' },
  { id: 'celestial', label: 'Celestial', primary: '#FEF08A', secondary: '#38BDF8' },
  { id: 'fire', label: 'Fiery', primary: '#FB923C', secondary: '#DC2626' },
];

const FONT_OPTIONS: Array<{ id: FrameTextFont; label: string }> = [
  { id: 'display', label: 'Display Crown' },
  { id: 'serif', label: 'Luxury Serif' },
  { id: 'modern', label: 'Modern Sans' },
  { id: 'bold', label: 'Bold Impact' },
  { id: 'mono', label: 'Monospace' },
  { id: 'script', label: 'Elegant Script' },
];

const POSITION_OPTIONS: Array<{ id: FrameTextPosition; label: string }> = [
  { id: 'bottom', label: 'Bottom Plate' },
  { id: 'top', label: 'Top Crest' },
  { id: 'ribbon', label: 'Wide Ribbon' },
  { id: 'top_banner', label: 'Top Banner' },
];

type CatalogFilter = 'all' | 'vip' | 'svip' | 'drafts' | 'disabled' | 'personal';

export const FrameStudioTab: React.FC<FrameStudioTabProps> = ({
  actor,
  frames,
  grants,
  users = [],
  canCreateFrames,
  onReload,
  onNotify,
  onRequestConfirm,
}) => {
  const isAdminOrOwner = actor.role === 'super_admin' || actor.role === 'admin';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Studio Editor State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<'frame' | 'entry' | 'membership'>('frame');
  const [membershipLevel, setMembershipLevel] = useState<MembershipLevel>('vip');
  const [frameStyle, setFrameStyle] = useState<FrameStylePreset>('golden');
  const [badgeLabel, setBadgeLabel] = useState('VIP');
  const [primaryColor, setPrimaryColor] = useState('#FDE047');
  const [secondaryColor, setSecondaryColor] = useState('#B45309');
  const [animationStyle, setAnimationStyle] = useState<'shimmer' | 'pulse' | 'aurora' | 'crown_rain' | 'none'>('shimmer');
  const [frameImageUrl, setFrameImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Custom Name on Frame
  const [customText, setCustomText] = useState('');
  const [textColor, setTextColor] = useState('#140826');
  const [textBgColor, setTextBgColor] = useState('#F3CF65');
  const [textFont, setTextFont] = useState<FrameTextFont>('display');
  const [textSize, setTextSize] = useState(9);
  const [textPosition, setTextPosition] = useState<FrameTextPosition>('bottom');

  // Pricing, Duration, Expiry & Visibility
  const [isFree, setIsFree] = useState(false);
  const [priceCoins, setPriceCoins] = useState('50000');
  const [durationDays, setDurationDays] = useState('30');
  const [availableUntil, setAvailableUntil] = useState('');
  const [shopVisible, setShopVisible] = useState(true);
  const [isPublished, setIsPublished] = useState(true);
  const [enabled, setEnabled] = useState(true);
  const [approvedForStaff, setApprovedForStaff] = useState(true);
  const [personalizedUser, setPersonalizedUser] = useState('');
  const [saving, setSaving] = useState(false);

  // Assign / Grant Panel
  const [grantTarget, setGrantTarget] = useState('');
  const [grantFrameId, setGrantFrameId] = useState(frames[0]?.id || '');
  const [grantDays, setGrantDays] = useState('30');
  const [grantNote, setGrantNote] = useState('');
  const [equipNow, setEquipNow] = useState(true);
  const [assigning, setAssigning] = useState(false);

  // Catalog filter
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('all');

  const assignableFrames = useMemo(
    () => (isAdminOrOwner ? frames : frames.filter((f) => f.approvedForStaff && f.enabled !== false)),
    [frames, isAdminOrOwner]
  );

  const filteredCatalog = useMemo(() => {
    return frames.filter((f) => {
      if (catalogFilter === 'vip') return f.membershipLevel === 'vip';
      if (catalogFilter === 'svip') return ['svip', 'royal', 'imperial'].includes(f.membershipLevel);
      if (catalogFilter === 'drafts') return f.isPublished === false;
      if (catalogFilter === 'disabled') return f.enabled === false;
      if (catalogFilter === 'personal') return Boolean(f.personalizedForUserId || f.personalizedForName);
      return true;
    });
  }, [frames, catalogFilter]);

  const resetStudio = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setCategory('frame');
    setMembershipLevel('vip');
    setFrameStyle('golden');
    setBadgeLabel('VIP');
    setPrimaryColor('#FDE047');
    setSecondaryColor('#B45309');
    setAnimationStyle('shimmer');
    setFrameImageUrl(null);
    setCustomText('');
    setTextColor('#140826');
    setTextBgColor('#F3CF65');
    setTextFont('display');
    setTextSize(9);
    setTextPosition('bottom');
    setIsFree(false);
    setPriceCoins('50000');
    setDurationDays('30');
    setAvailableUntil('');
    setShopVisible(true);
    setIsPublished(true);
    setEnabled(true);
    setApprovedForStaff(true);
    setPersonalizedUser('');
  };

  const loadFrameIntoStudio = (fr: CustomFrameDefinition) => {
    setEditingId(fr.id);
    setName(fr.name);
    setDescription(fr.description || '');
    setCategory(fr.category);
    setMembershipLevel(fr.membershipLevel);
    setFrameStyle(fr.frameStyle || 'golden');
    setBadgeLabel(fr.badgeLabel || 'VIP');
    setPrimaryColor(fr.primaryColor || '#FDE047');
    setSecondaryColor(fr.secondaryColor || '#B45309');
    setAnimationStyle(fr.animationStyle || 'shimmer');
    setFrameImageUrl(fr.frameImageUrl || null);
    setCustomText(fr.customText || '');
    setTextColor(fr.textColor || '#140826');
    setTextBgColor(fr.textBgColor || '#F3CF65');
    setTextFont(fr.textFont || 'display');
    setTextSize(fr.textSize || 9);
    setTextPosition(fr.textPosition || 'bottom');
    setIsFree(fr.priceCoins === 0);
    setPriceCoins(String(fr.priceCoins || 0));
    setDurationDays(String(fr.defaultDurationDays ?? 30));
    setAvailableUntil(fr.availableUntil ? fr.availableUntil.slice(0, 10) : '');
    setShopVisible(fr.shopVisible !== false);
    setIsPublished(fr.isPublished !== false);
    setEnabled(fr.enabled !== false);
    setApprovedForStaff(fr.approvedForStaff);
    setPersonalizedUser(fr.personalizedForUserId || fr.personalizedForName || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveFrame = async (publishOverride?: boolean) => {
    if (name.trim().length < 2) {
      onNotify('Enter a frame name (at least 2 characters).');
      return;
    }
    const finalPublished = publishOverride !== undefined ? publishOverride : isPublished;
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        category,
        membershipLevel,
        frameStyle,
        badgeLabel: badgeLabel.trim() || membershipLevel.toUpperCase(),
        primaryColor,
        secondaryColor,
        animationStyle,
        frameImageUrl,
        enabled,
        isPublished: finalPublished,
        shopVisible,
        availableUntil: availableUntil ? new Date(`${availableUntil}T23:59:59Z`).toISOString() : null,
        customText: customText.trim() || null,
        textColor,
        textBgColor,
        textFont,
        textSize,
        textPosition,
        personalizedForUserId: personalizedUser.trim() || null,
        defaultDurationDays: Math.max(0, Number(durationDays) || 0),
        approvedForStaff,
        priceCoins: isFree ? 0 : Math.max(0, Number(priceCoins) || 0),
      };

      if (editingId) {
        const res = await updateCustomFrameApi(editingId, payload);
        onNotify(`Saved changes to "${res.frame.name}". Rooms updated live!`);
      } else {
        const res = await createCustomFrameApi(payload);
        setGrantFrameId(res.frame.id);
        onNotify(
          finalPublished
            ? `Published "${res.frame.name}" to Frame Shop!`
            : `Saved draft "${res.frame.name}".`
        );
      }
      resetStudio();
      onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save frame.');
    } finally {
      setSaving(false);
    }
  };

  const previewMeta = {
    id: editingId || 'studio_preview',
    name: name || 'Preview Frame',
    badgeLabel: badgeLabel || membershipLevel.toUpperCase(),
    frameStyle,
    primaryColor,
    secondaryColor,
    animationStyle,
    frameImageUrl,
    membershipLevel,
    customText: customText || null,
    textColor,
    textBgColor,
    textFont,
    textSize,
    textPosition,
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Frame Creation & Design Studio */}
        {(canCreateFrames || isAdminOrOwner) && (
          <div className="lg:col-span-7 p-5 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/30 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#F3CF65] flex items-center gap-2">
                  <Sparkles className="w-5 h-5" />
                  {editingId ? 'Edit Frame Design' : 'Frame Creation Studio'}
                </h3>
                <p className="text-xs text-[#A89EC0]">
                  Upload PNG, GIF, or WebP frame art, add custom names, set pricing, and publish live.
                </p>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetStudio}
                  className="min-h-[36px] px-3 rounded-xl bg-white/10 text-xs font-semibold text-white inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> New Frame
                </button>
              )}
            </div>

            {/* Live Dual Preview (Profile Large + Voice Seat Small) */}
            <div className="rounded-2xl bg-[#090514] border border-white/10 p-4 flex flex-wrap items-center justify-around gap-6">
              <div className="flex flex-col items-center gap-2">
                <AvatarWithFrame
                  avatarUrl={actor.avatarUrl}
                  displayName={actor.displayName}
                  frameId="custom:preview"
                  frameMeta={previewMeta}
                  size="xl"
                />
                <span className="text-[11px] text-[#A89EC0]">Profile Preview</span>
              </div>
              <div className="flex flex-col items-center gap-2">
                <AvatarWithFrame
                  avatarUrl={actor.avatarUrl}
                  displayName={actor.displayName}
                  frameId="custom:preview"
                  frameMeta={previewMeta}
                  size="md"
                />
                <span className="text-[11px] text-[#A89EC0]">Voice Seat Preview</span>
              </div>
            </div>

            {/* Basic Identity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#B6ACC8] mb-1">Frame Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Royal Diamond Crown"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#B6ACC8] mb-1">Tier &amp; Category</label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={membershipLevel}
                    onChange={(e) => {
                      const val = e.target.value as MembershipLevel;
                      setMembershipLevel(val);
                      if (!editingId && (badgeLabel === 'VIP' || badgeLabel === 'SVIP' || badgeLabel === 'STANDARD')) {
                        setBadgeLabel(val.toUpperCase());
                      }
                    }}
                    className="min-h-[42px] px-2.5 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                  >
                    {Object.entries(MEMBERSHIP_LEVEL_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as 'frame' | 'entry' | 'membership')}
                    className="min-h-[42px] px-2.5 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                  >
                    <option value="frame">Avatar Frame</option>
                    <option value="entry">VIP Entry</option>
                    <option value="membership">Membership Pass</option>
                  </select>
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-[#B6ACC8] mb-1">Short Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe this frame in the shop"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                />
              </div>
            </div>

            {/* Frame Style Presets + Custom Art Upload */}
            <div className="space-y-3 pt-2 border-t border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">Artwork &amp; Style</span>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/webp,image/gif,image/jpeg"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setUploading(true);
                      try {
                        const res = await uploadCustomFrameMediaApi(file);
                        setFrameImageUrl(res.frameImageUrl);
                        onNotify('Frame asset uploaded. Preview updated!');
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Upload failed.');
                      } finally {
                        setUploading(false);
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[38px] px-3 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    {uploading ? 'Uploading...' : frameImageUrl ? 'Replace PNG/GIF' : 'Upload PNG / GIF / WebP'}
                  </button>
                  {frameImageUrl && (
                    <button
                      type="button"
                      onClick={() => setFrameImageUrl(null)}
                      className="min-h-[38px] px-2.5 rounded-xl bg-white/10 text-xs text-[#C4B5FD]"
                    >
                      Use Built-in Style
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {STYLE_PRESETS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setFrameStyle(st.id);
                      setPrimaryColor(st.primary);
                      setSecondaryColor(st.secondary);
                    }}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border transition-colors ${
                      frameStyle === st.id
                        ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F3CF65]'
                        : 'bg-[#09080D] border-white/10 text-[#B6ACC8] hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#B6ACC8] mb-1">Animation</label>
                  <select
                    value={animationStyle}
                    onChange={(e) => setAnimationStyle(e.target.value as typeof animationStyle)}
                    className="w-full min-h-[40px] px-2 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                  >
                    <option value="shimmer">Gold Shimmer</option>
                    <option value="pulse">Neon Pulse</option>
                    <option value="aurora">Aurora Glow</option>
                    <option value="crown_rain">Floating Crown</option>
                    <option value="none">Static</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#B6ACC8] mb-1">Primary Color</label>
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="w-full h-[40px] rounded-xl bg-[#09080D] border border-white/15 p-1"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#B6ACC8] mb-1">Secondary Color</label>
                  <input
                    type="color"
                    value={secondaryColor}
                    onChange={(e) => setSecondaryColor(e.target.value)}
                    className="w-full h-[40px] rounded-xl bg-[#09080D] border border-white/15 p-1"
                  />
                </div>
              </div>
            </div>

            {/* Custom Name on Frame */}
            <div className="space-y-3 pt-2 border-t border-white/10">
              <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Type className="w-4 h-4 text-[#F3CF65]" />
                Custom Name on Frame
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#B6ACC8] mb-1">Custom Name / Text</label>
                  <input
                    type="text"
                    maxLength={28}
                    value={customText}
                    onChange={(e) => setCustomText(e.target.value)}
                    placeholder="e.g. KING JUTT or SVIP 01"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#B6ACC8] mb-1">Fallback Badge Label</label>
                  <input
                    type="text"
                    maxLength={18}
                    value={badgeLabel}
                    onChange={(e) => setBadgeLabel(e.target.value)}
                    placeholder="VIP"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-[#F3CF65]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#B6ACC8] mb-1">Font Style</label>
                  <select
                    value={textFont}
                    onChange={(e) => setTextFont(e.target.value as FrameTextFont)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#B6ACC8] mb-1">Position</label>
                  <select
                    value={textPosition}
                    onChange={(e) => setTextPosition(e.target.value as FrameTextPosition)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                  >
                    {POSITION_OPTIONS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#B6ACC8] mb-1">Text Color</label>
                    <input
                      type="color"
                      value={textColor}
                      onChange={(e) => setTextColor(e.target.value)}
                      className="w-full h-[40px] rounded-xl bg-[#09080D] border border-white/15 p-1"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#B6ACC8] mb-1">Ribbon BG</label>
                    <input
                      type="color"
                      value={textBgColor}
                      onChange={(e) => setTextBgColor(e.target.value)}
                      className="w-full h-[40px] rounded-xl bg-[#09080D] border border-white/15 p-1"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-[#B6ACC8] mb-1">
                    Text Size: <span className="text-[#F3CF65] font-mono">{textSize}px</span>
                  </label>
                  <input
                    type="range"
                    min={7}
                    max={15}
                    value={textSize}
                    onChange={(e) => setTextSize(Number(e.target.value))}
                    className="w-full accent-[#D4AF37] mt-2"
                  />
                </div>
              </div>
            </div>

            {/* Pricing, Duration, Expiry & Personalization */}
            <div className="space-y-3 pt-2 border-t border-white/10">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#B6ACC8] mb-1">Price (Coins)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      disabled={isFree}
                      value={isFree ? '0' : priceCoins}
                      onChange={(e) => setPriceCoins(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono text-[#F3CF65] disabled:opacity-50"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-[#B6ACC8] mb-1">Duration (0 = Lifetime)</label>
                  <input
                    type="number"
                    min={0}
                    max={3650}
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#B6ACC8] mb-1">Shop Expiry Date (Optional)</label>
                  <input
                    type="date"
                    value={availableUntil}
                    onChange={(e) => setAvailableUntil(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-[#B6ACC8] mb-1">
                  Personalize for Specific User (Optional @username or User ID)
                </label>
                <input
                  type="text"
                  list="studio-users-datalist"
                  value={personalizedUser}
                  onChange={(e) => setPersonalizedUser(e.target.value)}
                  placeholder="Leave blank for everyone, or pick a user"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                />
                <datalist id="studio-users-datalist">
                  {users.map((u) => (
                    <option key={u.id} value={u.username}>
                      {u.displayName} (@{u.username})
                    </option>
                  ))}
                </datalist>
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#E6DFF5]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFree}
                    onChange={(e) => setIsFree(e.target.checked)}
                    className="w-4 h-4 accent-[#D4AF37]"
                  />
                  Free Frame
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shopVisible}
                    onChange={(e) => setShopVisible(e.target.checked)}
                    className="w-4 h-4 accent-[#D4AF37]"
                  />
                  Show in Frame Shop
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    className="w-4 h-4 accent-[#D4AF37]"
                  />
                  Active
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={approvedForStaff}
                    onChange={(e) => setApprovedForStaff(e.target.checked)}
                    className="w-4 h-4 accent-[#D4AF37]"
                  />
                  Staff Can Grant
                </label>
              </div>
            </div>

            {/* Save / Publish Actions */}
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveFrame(false)}
                className="min-h-[46px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                Save as Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveFrame(true)}
                className="min-h-[46px] rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                {saving ? 'Saving...' : editingId ? 'Save & Publish' : 'Publish Frame'}
              </button>
            </div>
          </div>
        )}

        {/* Right Column: Assign / Grant Frame Directly to Any User */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const fid = grantFrameId || assignableFrames[0]?.id;
            if (!fid || !grantTarget.trim()) return;
            setAssigning(true);
            try {
              const clean = grantTarget.trim().replace(/^@/, '').toLowerCase();
              const matchedUser = users.find(
                (u) =>
                  u.id === grantTarget.trim() ||
                  u.username.toLowerCase() === clean ||
                  u.displayName.toLowerCase() === clean
              );
              const selectedFrame = frames.find((f) => f.id === fid);
              if (equipNow && matchedUser && selectedFrame?.category === 'frame') {
                await equipUserFrameApi(matchedUser.id, fid, Number(grantDays) || 0);
                onNotify(`Granted & equipped "${selectedFrame.name}" on @${matchedUser.username}!`);
              } else {
                const res = await assignUserPrivilegeApi({
                  targetIdentifier: grantTarget.trim(),
                  frameId: fid,
                  durationDays: Number(grantDays) || 0,
                  note: grantNote.trim(),
                });
                onNotify(`Assigned "${res.grant.frameName}" to @${res.grant.username || grantTarget}`);
              }
              setGrantTarget('');
              setGrantNote('');
              onReload();
            } catch (err) {
              onNotify(err instanceof Error ? err.message : 'Unable to assign frame.');
            } finally {
              setAssigning(false);
            }
          }}
          className={`${canCreateFrames || isAdminOrOwner ? 'lg:col-span-5' : 'lg:col-span-12'} p-5 rounded-2xl bg-[#130F1F] border border-[#7C3AED]/35 space-y-4 self-start`}
        >
          <div>
            <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Award className="w-5 h-5 text-[#C4B5FD]" />
              Give Frame to Any User
            </h3>
            <p className="text-xs text-[#A89EC0]">
              Grant VIP, SVIP, or personalized frames directly to any member account.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] text-[#B6ACC8] mb-1">Recipient (@username or email)</label>
              <input
                type="text"
                required
                list="studio-users-datalist"
                value={grantTarget}
                onChange={(e) => setGrantTarget(e.target.value)}
                placeholder="@username or email"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#B6ACC8] mb-1">Select Frame / Pass</label>
              <select
                value={grantFrameId || assignableFrames[0]?.id || ''}
                onChange={(e) => setGrantFrameId(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
              >
                {assignableFrames.map((fr) => (
                  <option key={fr.id} value={fr.id}>
                    {fr.name} ({fr.membershipLevel.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#B6ACC8] mb-1">Days (0 = Lifetime)</label>
                <input
                  type="number"
                  min={0}
                  max={3650}
                  value={grantDays}
                  onChange={(e) => setGrantDays(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono text-[#F3CF65]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#B6ACC8] mb-1">Note</label>
                <input
                  type="text"
                  value={grantNote}
                  onChange={(e) => setGrantNote(e.target.value)}
                  placeholder="Optional note"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs text-white"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#F3CF65] cursor-pointer">
              <input
                type="checkbox"
                checked={equipNow}
                onChange={(e) => setEquipNow(e.target.checked)}
                className="w-4 h-4 accent-[#D4AF37]"
              />
              Equip on user&apos;s avatar right now
            </label>

            <button
              type="submit"
              disabled={assigning || assignableFrames.length === 0}
              className="w-full min-h-[46px] rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold disabled:opacity-40"
            >
              {assigning ? 'Assigning...' : equipNow ? 'Grant & Equip Now' : 'Grant Frame'}
            </button>
          </div>
        </form>
      </div>

      {/* Manage Official & Custom Frame Catalog */}
      <section className="p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-white">
            All Frames Catalog ({frames.length})
          </h3>
          <div className="flex items-center gap-1 p-1 bg-[#09080D] rounded-xl border border-white/10 overflow-x-auto">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'vip', label: 'VIP' },
                { id: 'svip', label: 'SVIP' },
                { id: 'drafts', label: 'Drafts' },
                { id: 'disabled', label: 'Disabled' },
                { id: 'personal', label: 'Personal' },
              ] as Array<{ id: CatalogFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCatalogFilter(tab.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
                  catalogFilter === tab.id ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredCatalog.map((fr) => (
            <div
              key={fr.id}
              className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 ${
                fr.enabled === false
                  ? 'bg-rose-950/20 border-rose-500/35 opacity-80'
                  : fr.isPublished === false
                    ? 'bg-amber-950/15 border-amber-500/35'
                    : 'bg-[#0B0912] border-white/10'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <AvatarWithFrame
                  avatarUrl={AVATAR_OPTIONS[0].url}
                  displayName={fr.name}
                  frameId={`custom:${fr.id}`}
                  frameMeta={{
                    id: fr.id,
                    name: fr.name,
                    badgeLabel: fr.badgeLabel,
                    frameStyle: fr.frameStyle,
                    primaryColor: fr.primaryColor,
                    secondaryColor: fr.secondaryColor,
                    animationStyle: fr.animationStyle,
                    frameImageUrl: fr.frameImageUrl || null,
                    customText: fr.customText || null,
                    textColor: fr.textColor,
                    textBgColor: fr.textBgColor,
                    textFont: fr.textFont,
                    textSize: fr.textSize,
                    textPosition: fr.textPosition,
                  }}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-white truncate">{fr.name}</div>
                  <div className="text-[11px] text-[#B6ACC8]">
                    {fr.membershipLevel.toUpperCase()} · {fr.priceCoins === 0 ? 'Free' : `${fr.priceCoins.toLocaleString()} coins`} ·{' '}
                    {fr.defaultDurationDays === 0 ? 'Lifetime' : `${fr.defaultDurationDays}d`}
                  </div>
                  <div className="text-[10px] text-[#A89EC0] mt-0.5 truncate">
                    {fr.isPublished === false ? 'Draft' : 'Published'} · {fr.enabled === false ? 'Disabled' : 'Active'}
                    {fr.shopVisible === false ? ' · Grant-only' : ''}
                    {fr.personalizedForName ? ` · For ${fr.personalizedForName}` : ''}
                  </div>
                </div>
              </div>

              {isAdminOrOwner && (
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => loadFrameIntoStudio(fr)}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#7C3AED]/80 hover:bg-[#7C3AED] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await updateCustomFrameApi(fr.id, { isPublished: fr.isPublished === false });
                        onNotify(`${fr.isPublished === false ? 'Published' : 'Moved to Draft'}: "${fr.name}".`);
                        onReload();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Update failed.');
                      }
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-[#F3CF65] text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    {fr.isPublished === false ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    {fr.isPublished === false ? 'Publish' : 'Unpublish'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await updateCustomFrameApi(fr.id, { enabled: fr.enabled === false });
                        onNotify(`${fr.enabled === false ? 'Enabled' : 'Disabled'} "${fr.name}".`);
                        onReload();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Update failed.');
                      }
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-[#E6DFF5] text-[11px] font-semibold"
                  >
                    {fr.enabled === false ? 'Enable' : 'Disable'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${fr.name}`}
                    onClick={() =>
                      onRequestConfirm({
                        title: `Delete "${fr.name}"?`,
                        message: 'Delete this frame from the catalog and unequip it from any members wearing it?',
                        confirmLabel: 'Delete Frame',
                        destructive: true,
                        onConfirm: async () => {
                          await deleteCustomFrameApi(fr.id);
                          onNotify(`Deleted frame "${fr.name}".`);
                          onReload();
                        },
                      })
                    }
                    className="min-h-[34px] px-2 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 text-rose-200 ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Active & Past Frame Grants */}
      <section className="p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-3">
        <h3 className="font-display text-lg font-bold text-white">
          Assigned &amp; Purchased Frames ({grants.length})
        </h3>
        {grants.length === 0 ? (
          <p className="text-xs text-[#8E83A8] py-4 text-center">No frame grants or purchases recorded yet.</p>
        ) : (
          <div className="divide-y divide-white/10 max-h-80 overflow-y-auto">
            {grants.map((g) => (
              <div key={g.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">
                    {g.displayName || g.userId} — <span className="text-[#F3CF65]">{g.frameName}</span>
                  </div>
                  <div className="text-[11px] text-[#A89EC0]">
                    {g.membershipLevel.toUpperCase()} · {g.status} ·{' '}
                    {g.expiresAt ? `Expires ${g.expiresAt.slice(0, 10)}` : 'Lifetime'} · By {g.grantedByName}
                  </div>
                </div>
                {isAdminOrOwner && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await actOnPrivilegeGrantApi(g.id, 'renew', 30);
                          onNotify(`Renewed "${g.frameName}" for +30 days.`);
                          onReload();
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'Unable to renew.');
                        }
                      }}
                      className="min-h-[34px] px-2.5 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" /> +30d
                    </button>
                    {g.status === 'active' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await actOnPrivilegeGrantApi(g.id, 'revoke');
                            onNotify(`Revoked "${g.frameName}" from ${g.displayName || 'user'}.`);
                            onReload();
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Unable to revoke.');
                          }
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/60 text-rose-200 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <X className="w-3 h-3" /> Revoke
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
