import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Coins,
  History,
  Lock,
  MessageSquare,
  Mic,
  Shield,
  Sparkles,
  Trash2,
  Tv,
  Upload,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import type {
  RoomChatPermission,
  RoomKickRecord,
  RoomMember,
  RoomMicPermission,
  RoomMode,
  RoomSummary,
} from '../shared/types';
import { ROOM_COVER_OPTIONS } from '../shared/types';
import {
  resolveRoomCoverUrl,
  getRoomCoverFallback,
  handleImageFallbackError,
} from '../shared/r2Media';
import {
  addRoomAdminApi,
  fetchRoomModerationApi,
  removeRoomAdminApi,
  type RoomModerationUser,
  updateRoomSettingsApi,
  uploadRoomCoverApi,
} from '../services/api';

interface RoomSettingScreenProps {
  open: boolean;
  room: RoomSummary;
  members?: RoomMember[];
  fallbackCover: string;
  onClose: () => void;
  onRoomUpdated: (room: RoomSummary) => void;
  onOpenThemeStudio: () => void;
  onOpenGuestsSetting: () => void;
  onNotify: (msg: string) => void;
}

type EditField =
  | 'name'
  | 'announcement'
  | 'fee'
  | 'chatPerm'
  | 'micPerm'
  | 'seatCount'
  | 'password'
  | 'admins'
  | 'blacklist'
  | 'kickHistory'
  | null;

const CHAT_PERM_LABELS: Record<RoomChatPermission, string> = {
  all: 'Everyone',
  members: 'Members',
  seated: 'Seated Speakers',
  admins: 'Admins Only',
};

const MIC_PERM_LABELS: Record<RoomMicPermission, string> = {
  all: 'Everyone',
  members: 'Members',
  admins: 'Admins Only',
};

const SEAT_PRESETS = [8, 9, 12, 16, 24, 30];

export const RoomSettingScreen: React.FC<RoomSettingScreenProps> = ({
  open,
  room,
  members = [],
  fallbackCover,
  onClose,
  onRoomUpdated,
  onOpenThemeStudio,
  onOpenGuestsSetting,
  onNotify,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [editField, setEditField] = useState<EditField>(null);
  const [nameInput, setNameInput] = useState(room.name);
  const [roomNumberInput, setRoomNumberInput] = useState(room.roomNumber || '');
  const [announcementInput, setAnnouncementInput] = useState(
    room.announcement || "Welcome everyone! Let's chat and have fun together."
  );
  const [feeInput, setFeeInput] = useState(String(room.memberFee ?? 0));
  const [passwordInput, setPasswordInput] = useState('');
  const [adminInput, setAdminInput] = useState('');

  const [modLoading, setModLoading] = useState(false);
  const [adminsList, setAdminsList] = useState<RoomModerationUser[]>([]);
  const [blockedList, setBlockedList] = useState<RoomModerationUser[]>([]);
  const [kickHistory, setKickHistory] = useState<RoomKickRecord[]>([]);

  const loadModeration = useCallback(async () => {
    setModLoading(true);
    try {
      const res = await fetchRoomModerationApi(room.id);
      setAdminsList(res.admins || []);
      setBlockedList(res.blacklisted || []);
      setKickHistory(res.kickHistory || []);
    } catch {
      // keep existing state if user lacks permission or transient failure
    } finally {
      setModLoading(false);
    }
  }, [room.id]);

  useEffect(() => {
    if (!open) return;
    void loadModeration();
  }, [open, loadModeration]);

  if (!open) return null;

  const savePatch = async (payload: Parameters<typeof updateRoomSettingsApi>[1], msg: string) => {
    setBusy(true);
    try {
      const res = await updateRoomSettingsApi(room.id, payload);
      onRoomUpdated(res.room);
      onNotify(msg);
      if (editField === 'blacklist') {
        void loadModeration();
      } else {
        setEditField(null);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save room settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const res = await uploadRoomCoverApi(room.id, file);
      onRoomUpdated(res.room);
      onNotify('Room cover updated!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to upload room cover.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddAdmin = async (identifier: string) => {
    const clean = identifier.trim();
    if (!clean) return;
    setBusy(true);
    try {
      const res = await addRoomAdminApi(room.id, clean);
      onRoomUpdated(res.room);
      setAdminInput('');
      await loadModeration();
      onNotify('Room admin added!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to add room admin.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveAdmin = async (targetUserId: string) => {
    setBusy(true);
    try {
      const res = await removeRoomAdminApi(room.id, targetUserId);
      onRoomUpdated(res.room);
      await loadModeration();
      onNotify('Room admin removed.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to remove room admin.');
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (field: EditField) => {
    setNameInput(room.name);
    setRoomNumberInput(room.roomNumber || '');
    setAnnouncementInput(room.announcement || "Welcome everyone! Let's chat and have fun together.");
    setFeeInput(String(room.memberFee ?? 0));
    setPasswordInput('');
    setAdminInput('');
    setEditField(field);
    if (field === 'admins' || field === 'blacklist' || field === 'kickHistory') {
      void loadModeration();
    }
  };

  const currentChatPerm: RoomChatPermission = room.chatPermission || 'all';
  const currentMicPerm: RoomMicPermission = room.micPermission || 'all';
  const currentMode: RoomMode = room.roomMode === 'video' ? 'video' : 'voice';

  const rowClass =
    'w-full min-h-[54px] px-4 flex items-center justify-between gap-3 hover:bg-white/5 text-left transition-colors';
  const chevronBadge = (
    <span className="w-6 h-6 rounded-md bg-gradient-to-br from-[#D946EF] to-[#9333EA] flex items-center justify-center shrink-0">
      <ChevronRight className="w-3.5 h-3.5 text-white" />
    </span>
  );

  return (
    <div className="fixed inset-0 z-[55] bg-gradient-to-b from-[#2A0E73] via-[#1B0747] to-[#11032E] text-white flex flex-col pt-safe pb-safe">
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handleCoverFile}
        className="hidden"
      />

      {/* Top Navigation Bar */}
      <div className="h-14 px-3 flex items-center justify-between border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to room"
          className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <h2 className="text-base font-bold tracking-wide">Room Settings</h2>
        <div className="w-10" />
      </div>

      {/* Scrollable Settings Sections */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 max-w-lg w-full mx-auto pb-10">
        {/* Profile / Room Cover Hero Card */}
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="w-full rounded-2xl bg-gradient-to-r from-[#C026D3] via-[#A855F7] to-[#EC4899] p-3.5 flex items-center justify-between gap-3 shadow-[0_8px_28px_rgba(192,38,211,0.45)] hover:brightness-105 transition-all text-left disabled:opacity-60"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative w-14 h-14 rounded-2xl overflow-hidden border-2 border-white/70 shrink-0">
              <img
                src={resolveRoomCoverUrl(room)}
                alt="Room cover"
                referrerPolicy="no-referrer"
                onError={(e) => handleImageFallbackError(e, getRoomCoverFallback(room.themeId))}
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-0 inset-x-0 bg-black/55 flex items-center justify-center py-0.5">
                <Upload className="w-3 h-3 text-white" />
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-white">Room Profile &amp; Cover</div>
              <div className="text-[11px] text-white/90 truncate mt-0.5">
                Owner: {room.hostName} · ID: <span className="font-mono-num font-bold">{room.roomNumber || room.id.slice(0, 8)}</span>
              </div>
              <div className="text-[10px] text-white/75 truncate mt-0.5">
                {busy ? 'Uploading...' : 'Tap to upload or select cover from Cloudflare R2'}
              </div>
            </div>
          </div>
          <span className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
            <ChevronRight className="w-4 h-4 text-white" />
          </span>
        </button>

        {/* Quick R2 Room Cover Presets */}
        <div className="rounded-2xl bg-[#1A0940]/90 border border-white/10 p-3 space-y-2">
          <div className="text-[11px] font-bold text-[#E9D5FF] flex items-center justify-between">
            <span>R2 Room Cover Presets</span>
            <span className="text-[10px] text-white/50 font-normal">Cloudflare R2</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {ROOM_COVER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={busy}
                onClick={() => void savePatch({ coverUrl: opt.url }, `Room cover updated to ${opt.label}!`)}
                className={`group relative aspect-video rounded-xl overflow-hidden border-2 transition-all ${
                  room.coverUrl === opt.url
                    ? 'border-[#F3CF65] shadow-[0_0_12px_rgba(243,207,101,0.5)] scale-105'
                    : 'border-white/15 hover:border-white/40'
                }`}
                title={opt.label}
              >
                <img
                  src={opt.url}
                  alt={opt.label}
                  onError={(e) => handleImageFallbackError(e, getRoomCoverFallback(opt.id))}
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                />
                <div className="absolute inset-x-0 bottom-0 bg-black/75 px-1 py-0.5 text-[9px] font-bold text-white text-center truncate">
                  {opt.label}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Basic Info */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#E9D5FF] px-1">Room Profile</div>
          <div className="rounded-2xl bg-[#1A0940]/90 border border-white/10 divide-y divide-white/10 overflow-hidden">
            <button type="button" onClick={() => openEdit('name')} className={rowClass}>
              <span className="text-sm font-semibold text-white shrink-0">Room Name &amp; ID</span>
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs text-[#C4B5FD] truncate max-w-[155px]">
                  {room.name} ({room.roomNumber || 'Auto'})
                </span>
                {chevronBadge}
              </div>
            </button>

            <button type="button" onClick={() => openEdit('announcement')} className={rowClass}>
              <span className="text-sm font-semibold text-white shrink-0">Announcement</span>
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs text-[#C4B5FD] truncate max-w-[155px]">
                  {room.announcement || 'Welcome everyone!'}
                </span>
                {chevronBadge}
              </div>
            </button>

            <div className="w-full min-h-[54px] px-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Tv className="w-4 h-4 text-rose-300" />
                <span className="text-sm font-semibold text-white">Room Mode</span>
              </div>
              <div className="flex rounded-xl bg-[#0F0529] p-0.5 border border-white/10">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void savePatch({ roomMode: 'voice' }, 'Switched to Voice Room.')}
                  className={`px-3 min-h-[34px] rounded-lg text-[11px] font-bold ${
                    currentMode === 'voice'
                      ? 'bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D]'
                      : 'text-[#C4B5FD]'
                  }`}
                >
                  Voice
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void savePatch({ roomMode: 'video' }, 'Switched to Video & Music Room.')}
                  className={`px-3 min-h-[34px] rounded-lg text-[11px] font-bold ${
                    currentMode === 'video'
                      ? 'bg-gradient-to-r from-rose-500 to-fuchsia-600 text-white'
                      : 'text-[#C4B5FD]'
                  }`}
                >
                  Video/Music
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenThemeStudio();
              }}
              className={rowClass}
            >
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FDE047]" />
                <span className="text-sm font-semibold text-white">Room Decoration</span>
              </div>
              {chevronBadge}
            </button>
          </div>
        </div>

        {/* Permissions & Mic Controls */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#E9D5FF] px-1">Chat, Mic &amp; Stage</div>
          <div className="rounded-2xl bg-[#1A0940]/90 border border-white/10 divide-y divide-white/10 overflow-hidden">
            <button type="button" onClick={() => openEdit('chatPerm')} className={rowClass}>
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare className="w-4 h-4 text-sky-300 shrink-0" />
                <span className="text-sm font-semibold text-white truncate">Who Can Send Room Chat</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-[#C4B5FD]">{CHAT_PERM_LABELS[currentChatPerm]}</span>
                {chevronBadge}
              </div>
            </button>

            <button type="button" onClick={() => openEdit('micPerm')} className={rowClass}>
              <div className="flex items-center gap-2 min-w-0">
                <Mic className="w-4 h-4 text-emerald-300 shrink-0" />
                <span className="text-sm font-semibold text-white truncate">Who Can Take The Mic</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-[#C4B5FD]">{MIC_PERM_LABELS[currentMicPerm]}</span>
                {chevronBadge}
              </div>
            </button>

            <button type="button" onClick={() => openEdit('seatCount')} className={rowClass}>
              <span className="text-sm font-semibold text-white">Number of Mic</span>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono-num font-bold text-[#FDE047]">
                  {room.maxSeats} Seats
                </span>
                {chevronBadge}
              </div>
            </button>

            <div className="w-full min-h-[54px] px-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-white">Super Mic</div>
                <div className="text-[10px] text-[#C4B5FD]">Boosted host &amp; seated stage mic mode</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(room.superMicEnabled)}
                disabled={busy}
                onClick={() =>
                  void savePatch(
                    { superMicEnabled: !room.superMicEnabled },
                    room.superMicEnabled ? 'Super Mic turned OFF.' : 'Super Mic turned ON!'
                  )
                }
                className={`w-12 h-7 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                  room.superMicEnabled ? 'bg-[#D4AF37] justify-end' : 'bg-white/25 justify-start'
                }`}
              >
                <span className="w-6 h-6 rounded-full bg-white shadow" />
              </button>
            </div>

            <div className="w-full min-h-[54px] px-4 flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-white">Require mic requests</span>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(room.requireMicRequests)}
                disabled={busy}
                onClick={() =>
                  void savePatch(
                    { requireMicRequests: !room.requireMicRequests },
                    room.requireMicRequests ? 'Open mic enabled.' : 'Mic requests required.'
                  )
                }
                className={`w-12 h-7 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                  room.requireMicRequests ? 'bg-[#D946EF] justify-end' : 'bg-white/25 justify-start'
                }`}
              >
                <span className="w-6 h-6 rounded-full bg-white shadow" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenGuestsSetting();
              }}
              className={rowClass}
            >
              <span className="text-sm font-semibold text-white">Guests Setting</span>
              {chevronBadge}
            </button>
          </div>
        </div>

        {/* Access & Security */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#E9D5FF] px-1">Access &amp; Security</div>
          <div className="rounded-2xl bg-[#1A0940]/90 border border-white/10 divide-y divide-white/10 overflow-hidden">
            <button type="button" onClick={() => openEdit('password')} className={rowClass}>
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#FDE047]" />
                <span className="text-sm font-semibold text-white">Room Password</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-xs font-bold ${room.isPrivate ? 'text-amber-300' : 'text-emerald-300'}`}>
                  {room.isPrivate ? 'Locked' : 'Open'}
                </span>
                {chevronBadge}
              </div>
            </button>

            <button type="button" onClick={() => openEdit('fee')} className={rowClass}>
              <span className="text-sm font-semibold text-white">Member Fee</span>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-mono-num font-bold text-[#FDE047]">
                  {(room.memberFee ?? 0).toLocaleString()}
                  <Coins className="w-3.5 h-3.5" />
                </span>
                {chevronBadge}
              </div>
            </button>
          </div>
        </div>

        {/* Moderation */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#E9D5FF] px-1">Moderation &amp; Logs</div>
          <div className="rounded-2xl bg-[#1A0940]/90 border border-white/10 divide-y divide-white/10 overflow-hidden">
            <button type="button" onClick={() => openEdit('admins')} className={rowClass}>
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-purple-300" />
                <span className="text-sm font-semibold text-white">Admins</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#C4B5FD] tabular-nums">
                  {(room.roomAdminIds || adminsList.map((a) => a.userId)).length}
                </span>
                {chevronBadge}
              </div>
            </button>

            <button type="button" onClick={() => openEdit('blacklist')} className={rowClass}>
              <div className="flex items-center gap-2">
                <UserX className="w-4 h-4 text-rose-300" />
                <span className="text-sm font-semibold text-white">Blocked List</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#C4B5FD] tabular-nums">
                  {(room.blacklistIds || []).length}
                </span>
                {chevronBadge}
              </div>
            </button>

            <button type="button" onClick={() => openEdit('kickHistory')} className={rowClass}>
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-amber-300" />
                <span className="text-sm font-semibold text-white">Kick History</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#C4B5FD] tabular-nums">{kickHistory.length}</span>
                {chevronBadge}
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Sub-Edit Modal */}
      {editField && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setEditField(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#1F0B4F] border border-[#C084FC]/50 p-5 space-y-4 shadow-2xl max-h-[82dvh] flex flex-col"
          >
            <div className="flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-[#FDE047]">
                {editField === 'name'
                  ? 'Edit Room Name & ID'
                  : editField === 'announcement'
                    ? 'Edit Announcement'
                    : editField === 'fee'
                      ? 'Set Member Fee'
                      : editField === 'chatPerm'
                        ? 'Who Can Send Room Chat'
                        : editField === 'micPerm'
                          ? 'Who Can Take The Mic'
                          : editField === 'seatCount'
                            ? 'Number of Mic Seats'
                            : editField === 'password'
                              ? 'Room Password'
                              : editField === 'admins'
                                ? 'Room Admins'
                                : editField === 'blacklist'
                                  ? 'Blocked List'
                                  : 'Kick History'}
              </h3>
              <button
                type="button"
                onClick={() => setEditField(null)}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-3">
              {editField === 'name' && (
                <>
                  <input
                    type="text"
                    maxLength={48}
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Room Name"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0F0529] border border-white/20 text-sm text-white focus:outline-none focus:border-[#D946EF]"
                  />
                  <input
                    type="text"
                    maxLength={24}
                    value={roomNumberInput}
                    onChange={(e) => setRoomNumberInput(e.target.value)}
                    placeholder="Room ID (letters, numbers, _ or -)"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0F0529] border border-white/20 text-sm font-mono-num text-white focus:outline-none focus:border-[#D946EF]"
                  />
                  <p className="text-[11px] text-[#C4B5FD]">
                    Use 3–24 letters, digits, underscores, or hyphens (e.g. RoyalJutt01).
                  </p>
                  <button
                    type="button"
                    disabled={busy || nameInput.trim().length < 2}
                    onClick={() =>
                      void savePatch(
                        {
                          name: nameInput.trim(),
                          roomNumber: roomNumberInput.trim() || undefined,
                        },
                        'Room name & ID updated!'
                      )
                    }
                    className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#D946EF] to-[#EC4899] text-sm font-bold disabled:opacity-50"
                  >
                    Save Changes
                  </button>
                </>
              )}

              {editField === 'announcement' && (
                <>
                  <textarea
                    rows={4}
                    maxLength={260}
                    value={announcementInput}
                    onChange={(e) => setAnnouncementInput(e.target.value)}
                    className="w-full p-3 rounded-xl bg-[#0F0529] border border-white/20 text-sm text-white focus:outline-none focus:border-[#D946EF]"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void savePatch(
                        { announcement: announcementInput.trim() },
                        'Announcement updated!'
                      )
                    }
                    className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#D946EF] to-[#EC4899] text-sm font-bold disabled:opacity-50"
                  >
                    Save Announcement
                  </button>
                </>
              )}

              {editField === 'fee' && (
                <>
                  <input
                    type="number"
                    min={0}
                    max={100000000}
                    value={feeInput}
                    onChange={(e) => setFeeInput(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0F0529] border border-white/20 text-sm font-mono-num text-white focus:outline-none focus:border-[#D946EF]"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void savePatch(
                        { memberFee: Math.max(0, Math.floor(Number(feeInput) || 0)) },
                        'Member fee updated!'
                      )
                    }
                    className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#D946EF] to-[#EC4899] text-sm font-bold disabled:opacity-50"
                  >
                    Save Fee
                  </button>
                </>
              )}

              {editField === 'chatPerm' && (
                <div className="grid grid-cols-2 gap-2.5">
                  {(['all', 'members', 'seated', 'admins'] as RoomChatPermission[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void savePatch(
                          { chatPermission: opt },
                          `Room chat set to ${CHAT_PERM_LABELS[opt]}.`
                        )
                      }
                      className={`min-h-[48px] rounded-xl text-xs font-bold border px-2 ${
                        currentChatPerm === opt
                          ? 'bg-gradient-to-r from-[#D946EF] to-[#EC4899] border-white text-white'
                          : 'bg-[#0F0529] border-white/15 text-[#C4B5FD]'
                      }`}
                    >
                      {CHAT_PERM_LABELS[opt]}
                    </button>
                  ))}
                </div>
              )}

              {editField === 'micPerm' && (
                <div className="grid grid-cols-3 gap-2">
                  {(['all', 'members', 'admins'] as RoomMicPermission[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void savePatch(
                          { micPermission: opt },
                          `Mic access set to ${MIC_PERM_LABELS[opt]}.`
                        )
                      }
                      className={`min-h-[48px] rounded-xl text-xs font-bold border px-2 ${
                        currentMicPerm === opt
                          ? 'bg-gradient-to-r from-[#D946EF] to-[#EC4899] border-white text-white'
                          : 'bg-[#0F0529] border-white/15 text-[#C4B5FD]'
                      }`}
                    >
                      {MIC_PERM_LABELS[opt]}
                    </button>
                  ))}
                </div>
              )}

              {editField === 'seatCount' && (
                <div className="grid grid-cols-3 gap-2.5">
                  {SEAT_PRESETS.map((count) => (
                    <button
                      key={count}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void savePatch({ maxSeats: count }, `Mic seats updated to ${count}.`)
                      }
                      className={`min-h-[52px] rounded-xl text-sm font-mono-num font-bold border ${
                        room.maxSeats === count
                          ? 'bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D] border-transparent'
                          : 'bg-[#0F0529] border-white/15 text-[#E9D5FF]'
                      }`}
                    >
                      {count} Mics
                    </button>
                  ))}
                </div>
              )}

              {editField === 'password' && (
                <div className="space-y-3">
                  <p className="text-xs text-[#C4B5FD]">
                    Status:{' '}
                    <span className={room.isPrivate ? 'text-amber-300 font-bold' : 'text-emerald-300 font-bold'}>
                      {room.isPrivate ? 'Password Protected' : 'Open (No Password)'}
                    </span>
                  </p>
                  <input
                    type="password"
                    maxLength={32}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="New password (min 3 characters)"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0F0529] border border-white/20 text-sm text-white focus:outline-none focus:border-[#D946EF]"
                  />
                  <button
                    type="button"
                    disabled={busy || passwordInput.trim().length < 3}
                    onClick={() =>
                      void savePatch({ passcode: passwordInput.trim() }, 'Room password saved!')
                    }
                    className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D] text-sm font-bold disabled:opacity-50"
                  >
                    Set / Update Password
                  </button>
                  {room.isPrivate && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void savePatch({ clearPasscode: true }, 'Room password removed.')}
                      className="w-full min-h-[44px] rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-sm font-bold"
                    >
                      Remove Password (Make Open)
                    </button>
                  )}
                </div>
              )}

              {editField === 'admins' && (
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={adminInput}
                      onChange={(e) => setAdminInput(e.target.value)}
                      placeholder="Username or User ID"
                      className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#0F0529] border border-white/20 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={busy || !adminInput.trim()}
                      onClick={() => void handleAddAdmin(adminInput)}
                      className="min-h-[42px] px-4 rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold disabled:opacity-50"
                    >
                      Add
                    </button>
                  </div>

                  {members.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] uppercase tracking-wider text-[#9C92B6]">
                        Quick Add From Room
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {members
                          .filter(
                            (m) =>
                              m.userId !== room.hostId &&
                              !(room.roomAdminIds || []).includes(m.userId)
                          )
                          .slice(0, 8)
                          .map((m) => (
                            <button
                              key={m.userId}
                              type="button"
                              disabled={busy}
                              onClick={() => void handleAddAdmin(m.userId)}
                              className="px-2.5 min-h-[32px] rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <UserCheck className="w-3 h-3 text-emerald-300" />
                              {m.displayName}
                            </button>
                          ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {modLoading ? (
                      <p className="text-xs text-[#C4B5FD] text-center py-4">Loading admins...</p>
                    ) : adminsList.length === 0 ? (
                      <p className="text-xs text-[#C4B5FD] text-center py-4">No room admins assigned yet.</p>
                    ) : (
                      adminsList.map((adm) => (
                        <div
                          key={adm.userId}
                          className="rounded-xl bg-[#0F0529] border border-white/10 px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <img
                              src={adm.avatarUrl}
                              alt={adm.displayName}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-full object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">{adm.displayName}</div>
                              <div className="text-[10px] text-[#9C92B6] truncate">@{adm.username}</div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRemoveAdmin(adm.userId)}
                            className="p-2 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/35"
                            aria-label={`Remove ${adm.displayName}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {editField === 'blacklist' && (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {modLoading ? (
                    <p className="text-xs text-[#C4B5FD] text-center py-4">Loading blocked users...</p>
                  ) : blockedList.length === 0 && (room.blacklistIds || []).length === 0 ? (
                    <p className="text-xs text-[#C4B5FD] text-center py-4">No users blocked.</p>
                  ) : (
                    (blockedList.length > 0
                      ? blockedList
                      : (room.blacklistIds || []).map((id) => ({
                          userId: id,
                          username: id,
                          displayName: id,
                          avatarUrl: '',
                          role: 'user' as const,
                        }))
                    ).map((u) => (
                      <div
                        key={u.userId}
                        className="px-3 py-2 rounded-xl bg-[#0F0529] border border-white/10 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {u.avatarUrl ? (
                            <img
                              src={u.avatarUrl}
                              alt={u.displayName}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-full object-cover shrink-0"
                            />
                          ) : null}
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{u.displayName}</div>
                            <div className="text-[10px] text-[#9C92B6] truncate font-mono-num">
                              @{u.username}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void savePatch(
                              {
                                blacklistIds: (room.blacklistIds || []).filter((id) => id !== u.userId),
                              },
                              'User unblocked.'
                            )
                          }
                          className="min-h-[34px] px-3 rounded-lg bg-rose-500/20 text-xs font-bold text-rose-200 shrink-0"
                        >
                          Unblock
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {editField === 'kickHistory' && (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {modLoading ? (
                    <p className="text-xs text-[#C4B5FD] text-center py-4">Loading kick history...</p>
                  ) : kickHistory.length === 0 ? (
                    <p className="text-xs text-[#C4B5FD] text-center py-4">No kick records yet.</p>
                  ) : (
                    kickHistory.map((k) => (
                      <div
                        key={k.id}
                        className="rounded-xl bg-[#0F0529] border border-white/10 px-3 py-2.5 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-white truncate">{k.targetName}</span>
                          <span className="text-[10px] text-[#9C92B6] shrink-0">
                            {new Date(k.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#C4B5FD]">
                          Removed by <span className="text-[#FDE047] font-semibold">{k.actorName}</span>
                          {k.reason ? ` · ${k.reason}` : ''}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
