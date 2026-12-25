import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Coins,
  Crown,
  Diamond,
  Flame,
  Image as ImageIcon,
  LogOut,
  MessageSquare,
  Mic,
  Plus,
  Search,
  Send,
  Shield,
  Smile,
  Square,
  Star,
  Swords,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  createFamilyApi,
  deleteFamilyMessageApi,
  fetchFamiliesApi,
  fetchFamilyInvitesApi,
  fetchFamilyMembersApi,
  fetchFamilyMessagesApi,
  fetchSocialDirectoryApi,
  fetchTopGiftersApi,
  inviteToFamilyApi,
  joinFamilyApi,
  leaveFamilyApi,
  respondToFamilyInviteApi,
  sendFamilyMessageApi,
} from '../services/api';
import {
  compressImageFile,
  readBlobAsDataUrl,
  validateChatMediaFile,
} from '../services/mediaUtils';
import { getStickerById, ROYAL_EMOJIS, ROYAL_STICKERS } from '../shared/chatStickers';
import {
  AVATAR_OPTIONS,
  type FamilyEmblem,
  type FamilyInviteRecord,
  type FamilyMemberItem,
  type FamilyMessageRecord,
  type FamilySummary,
  type PeriodType,
  type SocialFriendItem,
  type TopGifterEntry,
  type UserProfile,
} from '../shared/types';

interface FamilyHubViewProps {
  user: UserProfile | null;
  onRequireAuth: (afterAuth?: () => void) => void;
  onBack?: () => void;
  onNotify: (msg: string) => void;
}

const EMBLEM_OPTIONS: Array<{
  id: FamilyEmblem;
  label: string;
  Icon: React.FC<{ className?: string }>;
  grad: string;
}> = [
  { id: 'crown', label: 'Crown', Icon: Crown, grad: 'from-[#F59E0B] to-[#D97706]' },
  { id: 'flame', label: 'Flame', Icon: Flame, grad: 'from-[#F43F5E] to-[#EA580C]' },
  { id: 'shield', label: 'Shield', Icon: Shield, grad: 'from-[#7C3AED] to-[#4F46E5]' },
  { id: 'star', label: 'Star', Icon: Star, grad: 'from-[#EC4899] to-[#A855F7]' },
  { id: 'diamond', label: 'Diamond', Icon: Diamond, grad: 'from-[#06B6D4] to-[#6366F1]' },
  { id: 'swords', label: 'Swords', Icon: Swords, grad: 'from-[#EAB308] to-[#9333EA]' },
];

export function formatCompactCoins(val: number): string {
  const n = Math.max(0, Math.floor(Number(val) || 0));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(n >= 100_000 ? 0 : 1).replace(/\.0$/, '')}K`;
  return n.toLocaleString();
}

export const FamilyEmblemBadge: React.FC<{ emblem: FamilyEmblem; size?: 'sm' | 'md' | 'lg' }> = ({
  emblem,
  size = 'md',
}) => {
  const meta = EMBLEM_OPTIONS.find((e) => e.id === emblem) || EMBLEM_OPTIONS[0];
  const Icon = meta.Icon;
  const dims =
    size === 'sm' ? 'w-9 h-9 rounded-xl' : size === 'lg' ? 'w-14 h-14 rounded-2xl' : 'w-11 h-11 rounded-xl';
  const iconDims = size === 'sm' ? 'w-4.5 h-4.5' : size === 'lg' ? 'w-7 h-7' : 'w-5.5 h-5.5';
  return (
    <div
      className={`${dims} bg-gradient-to-br ${meta.grad} flex items-center justify-center shrink-0 shadow-lg ring-1 ring-white/20`}
    >
      <Icon className={`${iconDims} text-white`} />
    </div>
  );
};

const FAMILY_QUICK_PROMPTS = [
  { label: 'Hello Family 👋', text: 'Hello Family! 👋' },
  { label: 'Assalam-o-Alaikum', text: 'Assalam-o-Alaikum sab ko! 🤝' },
  { label: 'Voice Chat 🎤', text: 'Sab voice room mein aao! 🎤' },
  { label: 'Gift Time 👑', text: 'Family ranking #1 pe le chalte hain! 👑' },
];

function formatFamilyMsgTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatFamilyAudioDuration(sec?: number | null): string {
  if (!sec || !Number.isFinite(sec)) return '0:00';
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}`;
}

interface FamilyChatPanelProps {
  familyId: string;
  familyName: string;
  ownerId: string;
  userId: string;
  memberCount: number;
  className?: string;
  onOpenInvite: () => void;
  onNotify: (msg: string) => void;
}

const FamilyChatPanel: React.FC<FamilyChatPanelProps> = ({
  familyId,
  familyName,
  ownerId,
  userId,
  memberCount,
  className = '',
  onOpenInvite,
  onNotify,
}) => {
  const [messages, setMessages] = useState<FamilyMessageRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingLabel, setUploadingLabel] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [pickerTab, setPickerTab] = useState<'emoji' | 'stickers'>('emoji');
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const endRef = useRef<HTMLDivElement | null>(null);
  const photoRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);

  const stopTracks = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const rec = recorderRef.current;
    if (rec?.stream) {
      rec.stream.getTracks().forEach((t) => t.stop());
    }
    recorderRef.current = null;
    setRecording(false);
    setRecordSeconds(0);
  }, []);

  useEffect(() => {
    return () => stopTracks();
  }, [stopTracks]);

  useEffect(() => {
    if (!familyId || !userId) return;
    let active = true;
    const loadMessages = async () => {
      try {
        const res = await fetchFamilyMessagesApi(familyId);
        if (!active) return;
        const next = (res.messages || []) as unknown as FamilyMessageRecord[];
        setMessages((prev) => {
          if (prev.length !== next.length) {
            window.setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
          }
          return next;
        });
      } catch (err) {
        if (active && err instanceof Error) {
          onNotify(err.message);
        }
      }
    };
    void loadMessages();
    const timer = window.setInterval(() => void loadMessages(), 4500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [familyId, userId, onNotify]);

  const sendPayload = async (payload: {
    messageType: 'text' | 'voice' | 'sticker' | 'image';
    text?: string;
    mediaUrl?: string | null;
    mediaMime?: string | null;
    mediaSize?: number | null;
    stickerId?: string | null;
    durationSec?: number | null;
  }) => {
    if (sending) return;
    setSending(true);
    try {
      const res = await sendFamilyMessageApi(familyId, payload);
      if (res?.message) {
        const msg = res.message as unknown as FamilyMessageRecord;
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        window.setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to send family message.');
    } finally {
      setSending(false);
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || sending) return;
    const text = draft.trim();
    setDraft('');
    setShowPicker(false);
    await sendPayload({ messageType: 'text', text });
  };

  const handlePhotoSelected = async (file: File | undefined) => {
    if (!file) return;
    const check = validateChatMediaFile(file, 'image');
    if (!check.ok) {
      onNotify(check.error);
      return;
    }
    setUploadingLabel('Sending photo...');
    try {
      const mediaUrl = await compressImageFile(file, 960, 0.78);
      await sendPayload({
        messageType: 'image',
        text: '',
        mediaUrl,
        mediaMime: 'image/jpeg',
        mediaSize: file.size,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send photo.');
    } finally {
      setUploadingLabel(null);
      if (photoRef.current) photoRef.current.value = '';
    }
  };

  const handleStartVoice = async () => {
    if (recording || sending) return;
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      onNotify('Voice recording is not supported on this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';
      const rec = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      startRef.current = Date.now();
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        const durationSec = Math.max(1, (Date.now() - startRef.current) / 1000);
        const rawType = (rec.mimeType || 'audio/webm').split(';')[0];
        const blob = new Blob(chunksRef.current, { type: rawType });
        stopTracks();
        if (blob.size < 200) return;
        const fileLike = Object.assign(blob, {
          name: `family_voice_${Date.now()}.${rawType.includes('mp4') ? 'm4a' : 'webm'}`,
        });
        const check = validateChatMediaFile(fileLike, 'voice');
        if (!check.ok) {
          onNotify(check.error);
          return;
        }
        setUploadingLabel('Sending voice note...');
        try {
          const mediaUrl = await readBlobAsDataUrl(fileLike);
          await sendPayload({
            messageType: 'voice',
            text: '',
            mediaUrl,
            mediaMime: check.mime,
            mediaSize: fileLike.size,
            durationSec,
          });
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Unable to send voice note.');
        } finally {
          setUploadingLabel(null);
        }
      };
      recorderRef.current = rec;
      rec.start(250);
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          const next = s + 1;
          if (next >= 60 && recorderRef.current && recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
          }
          return next;
        });
      }, 1000);
    } catch {
      onNotify('Microphone permission denied. Allow microphone access to send voice notes.');
      stopTracks();
    }
  };

  const handleCancelVoice = () => {
    const rec = recorderRef.current;
    if (rec) {
      rec.onstop = null;
      if (rec.state !== 'inactive') rec.stop();
    }
    stopTracks();
  };

  const handleSendVoice = () => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') rec.stop();
  };

  return (
    <div className={`flex flex-col rounded-2xl bg-[#120626] border border-[#A855F7]/30 overflow-hidden ${className}`}>
      <input
        ref={photoRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handlePhotoSelected(e.target.files?.[0])}
      />

      {/* Chat Header */}
      <div className="shrink-0 px-3.5 py-2.5 bg-[#1B0839] border-b border-white/10 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-[#F3CF65] flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{familyName} Group Chat</span>
          </div>
          <div className="text-[10px] text-[#CBB6EB]">
            {memberCount} member{memberCount === 1 ? '' : 's'} · Chat, Photo &amp; Voice
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenInvite}
          className="min-h-[32px] px-2.5 rounded-full bg-[#D4AF37] text-[#09080D] text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
        >
          <UserPlus className="w-3.5 h-3.5" />
          Add Friends
        </button>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-2.5">
        {messages.length === 0 ? (
          <div className="text-center py-8 space-y-2.5">
            <MessageSquare className="w-8 h-8 mx-auto text-[#F3CF65]/60" />
            <div className="text-xs font-bold text-white">Welcome to {familyName} Chat! 👋</div>
            <p className="text-[11px] text-[#CBB6EB] max-w-xs mx-auto">
              Add friends to your family and send messages, greetings, photos, or voice notes together.
            </p>
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {FAMILY_QUICK_PROMPTS.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendPayload({ messageType: 'text', text: q.text })}
                  className="px-3 py-1.5 rounded-full bg-[#7C3AED]/35 hover:bg-[#9333EA]/50 border border-[#F3CF65]/40 text-[11px] font-bold text-[#FEF08A]"
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const mine = m.senderId === userId;
            const deleted = Boolean(m.deletedAt);
            const sticker = m.messageType === 'sticker' ? getStickerById(m.stickerId) : null;
            return (
              <div key={m.id} className={`flex gap-2 ${mine ? 'justify-end' : 'justify-start'}`}>
                {!mine && (
                  <img
                    src={m.senderAvatarUrl || AVATAR_OPTIONS[0].url}
                    alt={m.senderName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover border border-[#D4AF37]/35 shrink-0 mt-1"
                  />
                )}
                <div className={`max-w-[78%] flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                  {!mine && (
                    <div className="flex items-center gap-1 mb-0.5 px-1">
                      <span className="text-[10px] font-bold text-[#E9D5FF]">{m.senderName}</span>
                      {m.senderId === ownerId && (
                        <span className="text-[8px] font-bold px-1 rounded bg-[#F3CF65] text-[#09080D]">
                          Founder
                        </span>
                      )}
                    </div>
                  )}
                  <div
                    className={`rounded-2xl overflow-hidden ${
                      deleted
                        ? 'bg-white/5 border border-white/10 text-[#C4B5FD]/60 italic px-3 py-1.5 text-xs'
                        : m.messageType === 'sticker'
                          ? 'bg-transparent p-0.5'
                          : mine
                            ? 'bg-gradient-to-br from-[#9333EA] to-[#6B21A8] text-white rounded-br-sm'
                            : 'bg-[#260E4B] border border-[#A855F7]/25 text-white rounded-bl-sm'
                    }`}
                  >
                    {deleted ? (
                      <span>Message deleted</span>
                    ) : m.messageType === 'sticker' && sticker ? (
                      <div className={`px-3.5 py-2.5 rounded-2xl bg-gradient-to-br ${sticker.accent} flex flex-col items-center`}>
                        <span className="text-3xl leading-none">{sticker.emoji}</span>
                        <span className="text-[10px] font-bold text-white mt-0.5">{sticker.label}</span>
                      </div>
                    ) : m.messageType === 'image' && m.mediaUrl ? (
                      <button
                        type="button"
                        onClick={() => setLightboxImage(m.mediaUrl || null)}
                        className="block text-left"
                      >
                        <img
                          src={m.mediaUrl}
                          alt="Family shared"
                          className="max-w-[220px] max-h-[260px] object-cover rounded-xl"
                          loading="lazy"
                        />
                      </button>
                    ) : m.messageType === 'voice' && m.mediaUrl ? (
                      <div className="px-3 py-2 flex flex-col gap-1 min-w-[195px]">
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#FEF08A]">
                          <Mic className="w-3 h-3" />
                          <span>Voice chat</span>
                          {m.durationSec ? <span>· {formatFamilyAudioDuration(m.durationSec)}</span> : null}
                        </div>
                        <audio src={m.mediaUrl} controls preload="metadata" className="w-full h-8" />
                      </div>
                    ) : (
                      <div className="px-3 py-1.5 text-xs sm:text-sm whitespace-pre-wrap break-words">{m.text}</div>
                    )}
                  </div>
                  <div className="mt-0.5 px-1 flex items-center gap-1.5 text-[9px] text-[#C4B5FD]/65">
                    <span>{formatFamilyMsgTime(m.createdAt)}</span>
                    {mine && !deleted && (
                      <button
                        type="button"
                        onClick={() =>
                          void deleteFamilyMessageApi(familyId, m.id)
                            .then(() => {
                              setMessages((prev) =>
                                prev.map((item) =>
                                  item.id === m.id ? { ...item, deletedAt: new Date().toISOString() } : item
                                )
                              );
                            })
                            .catch((err) => onNotify(err instanceof Error ? err.message : 'Unable to delete message.'))
                        }
                        className="hover:text-rose-300"
                        title="Delete message"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {uploadingLabel && (
        <div className="shrink-0 px-3 py-1 bg-[#7C3AED]/25 text-[11px] font-semibold text-[#F3CF65] flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#F3CF65] animate-pulse" />
          {uploadingLabel}
        </div>
      )}

      {/* Emoji / Sticker Drawer */}
      {showPicker && (
        <div className="shrink-0 bg-[#1B0838] border-t border-white/10 px-3 py-2 max-h-44 overflow-y-auto">
          <div className="flex items-center gap-2 mb-1.5">
            <button
              type="button"
              onClick={() => setPickerTab('emoji')}
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                pickerTab === 'emoji' ? 'bg-[#D4AF37] text-[#09080D]' : 'bg-white/10 text-[#D6CEE8]'
              }`}
            >
              Emojis
            </button>
            <button
              type="button"
              onClick={() => setPickerTab('stickers')}
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                pickerTab === 'stickers' ? 'bg-[#D4AF37] text-[#09080D]' : 'bg-white/10 text-[#D6CEE8]'
              }`}
            >
              Stickers
            </button>
            <button
              type="button"
              onClick={() => setShowPicker(false)}
              className="ml-auto w-6 h-6 rounded-full bg-white/10 text-white flex items-center justify-center"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          {pickerTab === 'emoji' ? (
            <div className="grid grid-cols-8 gap-1">
              {ROYAL_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setDraft((p) => `${p}${em}`)}
                  className="h-8 rounded hover:bg-white/10 text-lg"
                >
                  {em}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-1.5">
              {ROYAL_STICKERS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setShowPicker(false);
                    void sendPayload({ messageType: 'sticker', stickerId: s.id, text: s.label });
                  }}
                  className={`rounded-xl p-1.5 bg-gradient-to-br ${s.accent} flex flex-col items-center`}
                >
                  <span className="text-xl leading-none">{s.emoji}</span>
                  <span className="text-[9px] font-bold text-white mt-0.5 truncate w-full text-center">{s.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Composer */}
      <div className="shrink-0 p-2.5 bg-[#1B0839] border-t border-white/10 space-y-2">
        {recording ? (
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-rose-950/60 border border-rose-400/50">
            <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse shrink-0" />
            <span className="text-xs font-bold text-white flex-1">
              Recording {formatFamilyAudioDuration(recordSeconds)}
            </span>
            <button
              type="button"
              onClick={handleCancelVoice}
              className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-semibold text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSendVoice}
              className="px-3 py-1 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D] text-[11px] font-bold inline-flex items-center gap-1"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              Send
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              {FAMILY_QUICK_PROMPTS.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendPayload({ messageType: 'text', text: q.text })}
                  className="px-2.5 py-1 rounded-full bg-[#2A104E] hover:bg-[#4C1D95] border border-[#A855F7]/30 text-[10px] font-semibold text-[#FEF08A] whitespace-nowrap shrink-0"
                >
                  {q.label}
                </button>
              ))}
            </div>
            <form onSubmit={handleSendText} className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => photoRef.current?.click()}
                disabled={Boolean(uploadingLabel)}
                className="w-9 h-9 rounded-full bg-[#2D1454] border border-[#A855F7]/40 hover:bg-white/20 text-[#FEF08A] flex items-center justify-center shrink-0"
                title="Send picture"
                aria-label="Send picture"
              >
                <ImageIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowPicker((v) => !v)}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-[#F3CF65] flex items-center justify-center shrink-0"
                title="Emojis & Stickers"
                aria-label="Emojis and Stickers"
              >
                <Smile className="w-4 h-4" />
              </button>
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Type message in ${familyName}...`}
                maxLength={1000}
                className="flex-1 min-w-0 min-h-[38px] px-3 rounded-full bg-[#0F0424] border border-[#A855F7]/45 text-xs sm:text-sm text-white placeholder-[#B6ACC8]/70 focus:outline-none focus:border-[#D4AF37]"
              />
              <button
                type="button"
                onClick={() => void handleStartVoice()}
                disabled={Boolean(uploadingLabel) || sending}
                className="w-9 h-9 rounded-full bg-gradient-to-br from-[#EC4899] to-[#7C3AED] text-white shadow-md flex items-center justify-center shrink-0"
                title="Record voice chat"
                aria-label="Record voice chat"
              >
                <Mic className="w-4 h-4" />
              </button>
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all ${
                  draft.trim()
                    ? 'bg-gradient-to-br from-[#D4AF37] to-[#F3CF65] text-[#09080D] shadow-md'
                    : 'bg-white/10 text-white/45'
                }`}
                title="Send message"
                aria-label="Send message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </>
        )}
      </div>

      {lightboxImage && (
        <div
          className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img src={lightboxImage} alt="Family photo preview" className="max-w-full max-h-[85vh] rounded-xl object-contain" />
        </div>
      )}
    </div>
  );
};

export const FamilyHubView: React.FC<FamilyHubViewProps> = ({
  user,
  onRequireAuth,
  onBack,
  onNotify,
}) => {
  const [tab, setTab] = useState<'families' | 'gifters' | 'mine'>('families');
  const [period, setPeriod] = useState<PeriodType>('day');
  const [searchQuery, setSearchQuery] = useState('');
  const [families, setFamilies] = useState<FamilySummary[]>([]);
  const [myFamilyId, setMyFamilyId] = useState<string | null>(null);
  const [gifters, setGifters] = useState<TopGifterEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyFamilyId, setBusyFamilyId] = useState<string | null>(null);

  // Create Family Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [emblemDraft, setEmblemDraft] = useState<FamilyEmblem>('crown');
  const [creating, setCreating] = useState(false);

  // Family Detail Sheet
  const [detailFamilyId, setDetailFamilyId] = useState<string | null>(null);
  const [detailFamily, setDetailFamily] = useState<FamilySummary | null>(null);
  const [detailMembers, setDetailMembers] = useState<FamilyMemberItem[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailSubTab, setDetailSubTab] = useState<'chat' | 'members'>('chat');
  const [mySubTab, setMySubTab] = useState<'chat' | 'members'>('chat');
  const [myMembers, setMyMembers] = useState<FamilyMemberItem[]>([]);

  // Family Invites & Add Friends Modal
  const [invites, setInvites] = useState<FamilyInviteRecord[]>([]);
  const [respondingInviteId, setRespondingInviteId] = useState<string | null>(null);
  const [inviteModalFamily, setInviteModalFamily] = useState<FamilySummary | null>(null);
  const [inviteFriends, setInviteFriends] = useState<SocialFriendItem[]>([]);
  const [inviteSearch, setInviteSearch] = useState('');
  const [inviteExistingIds, setInviteExistingIds] = useState<Set<string>>(new Set());
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());
  const [invitingUid, setInvitingUid] = useState<string | null>(null);
  const [loadingInviteFriends, setLoadingInviteFriends] = useState(false);

  const currentUserId = user?.id || '';

  const loadFamilies = useCallback(async () => {
    try {
      const res = await fetchFamiliesApi(period, searchQuery);
      setFamilies(res.families);
      setMyFamilyId(res.myFamilyId);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load families');
    }
  }, [period, searchQuery, onNotify]);

  const loadGifters = useCallback(async () => {
    try {
      const res = await fetchTopGiftersApi(period);
      setGifters(res.gifters);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load top gifters');
    }
  }, [period, onNotify]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([loadFamilies(), loadGifters()]).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [loadFamilies, loadGifters]);

  const openDetail = useCallback(
    async (familyId: string) => {
      setDetailFamilyId(familyId);
      setDetailLoading(true);
      try {
        const res = await fetchFamilyMembersApi(familyId, period);
        setDetailFamily(res.family);
        setDetailMembers(res.members);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Could not load family details');
        setDetailFamilyId(null);
      } finally {
        setDetailLoading(false);
      }
    },
    [period, onNotify]
  );

  // Refresh open detail when period changes
  useEffect(() => {
    if (detailFamilyId) {
      void openDetail(detailFamilyId);
    }
  }, [detailFamilyId, period, openDetail]);

  useEffect(() => {
    if (!currentUserId) {
      setInvites([]);
      return;
    }
    let active = true;
    const loadInvites = () => {
      void fetchFamilyInvitesApi()
        .then((res) => {
          if (active) setInvites(res.invites || []);
        })
        .catch(() => {});
    };
    loadInvites();
    const timer = window.setInterval(loadInvites, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [currentUserId]);

  useEffect(() => {
    if (!myFamilyId || !currentUserId) {
      setMyMembers([]);
      return;
    }
    let active = true;
    void fetchFamilyMembersApi(myFamilyId, period)
      .then((res) => {
        if (active) setMyMembers(res.members);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [myFamilyId, period, currentUserId]);

  const openInviteFriendsModal = useCallback(
    async (family: FamilySummary) => {
      if (!user) {
        onRequireAuth();
        return;
      }
      setInviteModalFamily(family);
      setInviteSearch('');
      setInvitedIds(new Set());
      setLoadingInviteFriends(true);
      try {
        const [dirRes, memRes] = await Promise.all([
          fetchSocialDirectoryApi(''),
          fetchFamilyMembersApi(family.id, period),
        ]);
        const memberSet = new Set(memRes.members.map((m) => m.userId));
        setInviteExistingIds(memberSet);
        const sorted = [...dirRes.users].sort((a, b) => {
          const scoreA = (a.isFollowing && a.isFollower ? 2 : a.isFollowing || a.isFollower ? 1 : 0);
          const scoreB = (b.isFollowing && b.isFollower ? 2 : b.isFollowing || b.isFollower ? 1 : 0);
          return scoreB - scoreA;
        });
        setInviteFriends(sorted);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Unable to load friends list.');
      } finally {
        setLoadingInviteFriends(false);
      }
    },
    [user, onRequireAuth, period, onNotify]
  );

  const handleSendFamilyInvite = async (friend: SocialFriendItem) => {
    if (!inviteModalFamily) return;
    setInvitingUid(friend.id);
    try {
      await inviteToFamilyApi(inviteModalFamily.id, friend.id);
      setInvitedIds((prev) => new Set(prev).add(friend.id));
      onNotify(`Invitation sent to ${friend.displayName}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to invite friend.');
    } finally {
      setInvitingUid(null);
    }
  };

  const handleRespondInvite = async (inv: FamilyInviteRecord, accept: boolean) => {
    setRespondingInviteId(inv.familyId);
    try {
      await respondToFamilyInviteApi(inv.id || inv.familyId, accept);
      setInvites((prev) => prev.filter((item) => item.familyId !== inv.familyId));
      await loadFamilies();
      if (accept) {
        setTab('mine');
        setMySubTab('chat');
        onNotify(`Joined ${inv.familyName}! Family chat unlocked.`);
      } else {
        onNotify(`Declined invitation to ${inv.familyName}.`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update family invitation.');
    } finally {
      setRespondingInviteId(null);
    }
  };

  const handleOpenCreate = () => {
    if (!user) {
      onRequireAuth(() => setCreateOpen(true));
      return;
    }
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameDraft.trim();
    if (cleanName.length < 2) {
      onNotify('Enter a family name (2–36 characters).');
      return;
    }
    setCreating(true);
    try {
      const res = await createFamilyApi({
        name: cleanName,
        tag: tagDraft.trim().toUpperCase(),
        description: descDraft.trim(),
        emblem: emblemDraft,
      });
      setCreateOpen(false);
      setNameDraft('');
      setTagDraft('');
      setDescDraft('');
      setEmblemDraft('crown');
      onNotify(`Created family "${res.family.name}"! Add friends & start chatting.`);
      await loadFamilies();
      setTab('mine');
      setMySubTab('chat');
      setDetailSubTab('chat');
      void openDetail(res.family.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create family');
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (family: FamilySummary) => {
    if (!user) {
      onRequireAuth(() => void handleJoin(family));
      return;
    }
    setBusyFamilyId(family.id);
    try {
      await joinFamilyApi(family.id);
      onNotify(`Joined ${family.name}! Chat & voice notes unlocked.`);
      await loadFamilies();
      setTab('mine');
      setMySubTab('chat');
      setDetailSubTab('chat');
      await openDetail(family.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to join family');
    } finally {
      setBusyFamilyId(null);
    }
  };

  const handleLeave = async (family: FamilySummary) => {
    if (!user) return;
    setBusyFamilyId(family.id);
    try {
      await leaveFamilyApi(family.id);
      onNotify(`Left ${family.name}.`);
      setDetailFamilyId(null);
      setDetailFamily(null);
      await loadFamilies();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to leave family');
    } finally {
      setBusyFamilyId(null);
    }
  };

  const myFamily = families.find((f) => f.id === myFamilyId) || null;
  const periodLabel = period === 'day' ? 'Today (24h)' : period === 'week' ? 'This Week (7d)' : 'This Month (30d)';

  return (
    <div className="min-h-[calc(100dvh-4rem)] pb-24 md:pb-12 bg-gradient-to-b from-[#4C1291] via-[#1B0938] to-[#0B0417]">
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 space-y-4">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#F3CF65] shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3CF65] truncate">
                Royal Families
              </h1>
              <p className="text-xs text-[#D9C6F8] truncate">
                Everyone can create or join a family &amp; compete daily
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="min-h-[40px] px-3.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F59E0B] hover:brightness-110 text-[#09080D] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-lg"
          >
            <Plus className="w-4 h-4" />
            Create Family
          </button>
        </div>

        {/* Period Switcher: Day | Week | Month */}
        <div className="flex items-center justify-between gap-3 bg-[#160830]/90 border border-[#A855F7]/25 rounded-2xl p-1.5">
          <div className="grid grid-cols-3 gap-1 flex-1">
            {(
              [
                { id: 'day', label: 'Day' },
                { id: 'week', label: 'Week' },
                { id: 'month', label: 'Month' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`min-h-[38px] rounded-xl text-xs font-bold transition-colors ${
                  period === p.id
                    ? 'bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D] shadow'
                    : 'text-[#D9C6F8] hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <span className="hidden sm:inline-block pr-2 text-xs text-[#CBB6EB] whitespace-nowrap">
            {periodLabel}
          </span>
        </div>

        {/* Pending Family Invites */}
        {invites.length > 0 && (
          <div className="space-y-2">
            {invites.map((inv) => (
              <div
                key={inv.familyId}
                className="p-3.5 rounded-2xl bg-gradient-to-r from-[#3D1D66] to-[#230B42] border border-[#F3CF65]/55 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FamilyEmblemBadge emblem={inv.emblem || 'crown'} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#FEF08A] truncate">
                      Family Invite: {inv.familyName} {inv.familyTag ? `[${inv.familyTag}]` : ''}
                    </div>
                    <div className="text-[11px] text-[#E9D5FF] truncate">
                      Invited by {inv.inviterName} — accept to chat with family friends
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={respondingInviteId === inv.familyId}
                    onClick={() => void handleRespondInvite(inv, false)}
                    className="min-h-[34px] px-3 rounded-xl bg-white/10 text-xs font-semibold text-white"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={respondingInviteId === inv.familyId}
                    onClick={() => void handleRespondInvite(inv, true)}
                    className="min-h-[34px] px-3.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D] text-xs font-bold"
                  >
                    {respondingInviteId === inv.familyId ? 'Joining...' : 'Accept & Chat'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Primary Tabs: Families | Top Gifters | My Family */}
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#140729] rounded-xl border border-white/10">
          {(
            [
              { id: 'families', label: 'Families' },
              { id: 'gifters', label: 'Top Gifters' },
              { id: 'mine', label: 'My Family' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-gradient-to-r from-[#9333EA] to-[#C026D3] text-white shadow'
                  : 'text-[#CBB6EB] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {tab === 'families' && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#A78BFA] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search family name, tag, or founder..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#140729] border border-[#A855F7]/30 text-sm text-white placeholder-[#A78BFA] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            {loading ? (
              <div className="p-8 text-center text-sm text-[#CBB6EB] bg-[#160830]/70 rounded-2xl border border-white/10">
                Loading families...
              </div>
            ) : families.length === 0 ? (
              <div className="p-8 text-center space-y-3 bg-[#160830]/70 rounded-2xl border border-[#D4AF37]/25">
                <Users className="w-10 h-10 mx-auto text-[#F3CF65]/80" />
                <div className="text-sm font-bold text-white">No families yet</div>
                <p className="text-xs text-[#CBB6EB] max-w-sm mx-auto">
                  Anyone can start a family! Create the first Royal Family and lead the daily gifting chart.
                </p>
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="min-h-[42px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Create First Family
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {families.map((fam) => {
                  const rankColor =
                    fam.rank === 1
                      ? 'text-[#F3CF65]'
                      : fam.rank === 2
                        ? 'text-[#E2E8F0]'
                        : fam.rank === 3
                          ? 'text-[#FB923C]'
                          : 'text-[#A78BFA]';
                  return (
                    <div
                      key={fam.id}
                      onClick={() => void openDetail(fam.id)}
                      className={`p-3.5 sm:p-4 rounded-2xl border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                        fam.isMember
                          ? 'bg-[#250E4F]/90 border-[#F3CF65]/55'
                          : 'bg-[#160830]/85 border-white/10 hover:border-[#A855F7]/50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`w-7 text-center font-mono-num text-sm font-bold shrink-0 ${rankColor}`}>
                          {fam.rank === 1 ? <Crown className="w-5 h-5 mx-auto text-[#F3CF65]" /> : `#${fam.rank}`}
                        </span>
                        <FamilyEmblemBadge emblem={fam.emblem} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-sm font-bold text-white truncate">{fam.name}</span>
                            {fam.tag && (
                              <span className="text-[10px] font-bold text-[#F3CF65] bg-[#D4AF37]/15 border border-[#D4AF37]/35 px-1.5 py-0.5 rounded shrink-0">
                                {fam.tag}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5 text-[11px] text-[#CBB6EB] mt-0.5">
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3 h-3" />
                              {fam.memberCount}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[#F3CF65] font-mono-num font-semibold">
                              <Coins className="w-3 h-3" />
                              {formatCompactCoins(fam.giftCoins)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                        {fam.isMember ? (
                          <button
                            type="button"
                            onClick={() => void openDetail(fam.id)}
                            className="min-h-[36px] px-3 rounded-xl bg-[#D4AF37]/20 border border-[#F3CF65]/50 text-[#F3CF65] text-xs font-bold"
                          >
                            Joined
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyFamilyId === fam.id}
                            onClick={() => void handleJoin(fam)}
                            className="min-h-[36px] px-3.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#C026D3] hover:brightness-110 text-white text-xs font-bold disabled:opacity-50"
                          >
                            {busyFamilyId === fam.id ? '...' : 'Join'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'gifters' && (
          <div className="bg-[#160830]/85 border border-[#D4AF37]/25 rounded-2xl overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-[#CBB6EB]">Loading top gifters...</div>
            ) : gifters.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#CBB6EB]">
                No gifts sent during {periodLabel.toLowerCase()} yet. Send a gift in any Voice Room to take #1!
              </div>
            ) : (
              <div className="divide-y divide-white/10">
                {gifters.map((g) => (
                  <div key={g.userId} className="flex items-center justify-between gap-3 px-4 py-3.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 text-center font-mono-num text-sm font-bold shrink-0 ${
                          g.rank === 1
                            ? 'text-[#F3CF65]'
                            : g.rank === 2
                              ? 'text-[#E2E8F0]'
                              : g.rank === 3
                                ? 'text-[#FB923C]'
                                : 'text-[#A78BFA]'
                        }`}
                      >
                        {g.rank === 1 ? <Crown className="w-5 h-5 mx-auto text-[#F3CF65]" /> : `#${g.rank}`}
                      </span>
                      <img
                        src={g.avatarUrl || AVATAR_OPTIONS[0].url}
                        alt={g.displayName}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover border border-[#D4AF37]/40 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-bold text-white truncate">{g.displayName}</span>
                          {g.familyName && (
                            <span className="text-[10px] font-semibold text-[#E9D5FF] bg-[#7C3AED]/30 px-1.5 py-0.5 rounded truncate max-w-[96px]">
                              {g.familyTag || g.familyName}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#CBB6EB]">
                          @{g.username} · {g.giftCount} gift{g.giftCount === 1 ? '' : 's'}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-sm font-bold text-[#F3CF65] inline-flex items-center gap-1">
                        <Coins className="w-3.5 h-3.5" />
                        {g.totalCoins.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-[#CBB6EB]">{period}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'mine' && (
          <div>
            {!user ? (
              <div className="p-8 text-center space-y-3 bg-[#160830]/85 rounded-2xl border border-white/10">
                <p className="text-sm text-[#E9D5FF]">Sign in to create or join your family.</p>
                <button
                  type="button"
                  onClick={() => onRequireAuth()}
                  className="min-h-[42px] px-5 rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold"
                >
                  Sign In
                </button>
              </div>
            ) : !myFamily ? (
              <div className="p-8 text-center space-y-3 bg-[#160830]/85 rounded-2xl border border-[#A855F7]/30">
                <Users className="w-10 h-10 mx-auto text-[#C084FC]" />
                <div className="text-sm font-bold text-white">You haven&apos;t joined a family yet</div>
                <p className="text-xs text-[#CBB6EB] max-w-sm mx-auto">
                  Join any existing family in the Families tab or create your own in seconds.
                </p>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setTab('families')}
                    className="min-h-[40px] px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold"
                  >
                    Browse Families
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenCreate}
                    className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Plus className="w-4 h-4" />
                    Create Family
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-5 rounded-2xl bg-gradient-to-br from-[#2B0F5B] to-[#140729] border border-[#F3CF65]/45 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <FamilyEmblemBadge emblem={myFamily.emblem} size="lg" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <h2 className="font-display text-lg font-bold text-white truncate">
                            {myFamily.name}
                          </h2>
                          {myFamily.tag && (
                            <span className="text-[11px] font-bold text-[#F3CF65] bg-[#D4AF37]/20 border border-[#D4AF37]/40 px-2 py-0.5 rounded shrink-0">
                              {myFamily.tag}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#D9C6F8] mt-0.5">
                          {myFamily.description || 'Competing together & chatting with friends.'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-3 rounded-xl bg-black/25 border border-white/10 text-center">
                      <div className="text-lg font-bold text-[#F3CF65] font-mono-num">
                        #{myFamily.rank}
                      </div>
                      <div className="text-[11px] text-[#CBB6EB]">Rank</div>
                    </div>
                    <div className="p-3 rounded-xl bg-black/25 border border-white/10 text-center">
                      <div className="text-lg font-bold text-white font-mono-num">
                        {myFamily.memberCount}
                      </div>
                      <div className="text-[11px] text-[#CBB6EB]">Members</div>
                    </div>
                    <div className="p-3 rounded-xl bg-black/25 border border-white/10 text-center">
                      <div className="text-lg font-bold text-[#F3CF65] font-mono-num">
                        {formatCompactCoins(myFamily.giftCoins)}
                      </div>
                      <div className="text-[11px] text-[#CBB6EB]">{period} gifts</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void openInviteFriendsModal(myFamily)}
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F59E0B] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <UserPlus className="w-4 h-4" />
                      Add Friends
                    </button>
                    <button
                      type="button"
                      disabled={busyFamilyId === myFamily.id}
                      onClick={() => void handleLeave(myFamily)}
                      className="min-h-[40px] px-4 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Leave
                    </button>
                  </div>
                </div>

                {/* My Family Chat / Members Switch */}
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#140729] rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => setMySubTab('chat')}
                    className={`min-h-[36px] rounded-lg text-xs font-bold ${
                      mySubTab === 'chat'
                        ? 'bg-gradient-to-r from-[#9333EA] to-[#C026D3] text-white'
                        : 'text-[#CBB6EB]'
                    }`}
                  >
                    Family Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setMySubTab('members')}
                    className={`min-h-[36px] rounded-lg text-xs font-bold ${
                      mySubTab === 'members'
                        ? 'bg-gradient-to-r from-[#9333EA] to-[#C026D3] text-white'
                        : 'text-[#CBB6EB]'
                    }`}
                  >
                    Members ({myMembers.length || myFamily.memberCount})
                  </button>
                </div>

                {mySubTab === 'chat' ? (
                  <FamilyChatPanel
                    familyId={myFamily.id}
                    familyName={myFamily.name}
                    ownerId={myFamily.ownerId}
                    userId={currentUserId}
                    memberCount={myFamily.memberCount}
                    className="h-[58dvh] min-h-[380px] max-h-[540px]"
                    onOpenInvite={() => void openInviteFriendsModal(myFamily)}
                    onNotify={onNotify}
                  />
                ) : (
                  <div className="space-y-2">
                    {myMembers.map((m, idx) => (
                      <div
                        key={m.userId}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#160830] border border-white/10"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 text-center text-xs font-mono-num font-bold text-[#CBB6EB]">
                            #{idx + 1}
                          </span>
                          <img
                            src={m.avatarUrl || AVATAR_OPTIONS[0].url}
                            alt={m.displayName}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover border border-[#D4AF37]/35 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-bold text-white truncate">{m.displayName}</span>
                              {m.role === 'owner' && (
                                <span className="text-[9px] font-bold text-[#09080D] bg-[#F3CF65] px-1.5 py-0.5 rounded shrink-0">
                                  Founder
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[#A78BFA]">@{m.username}</div>
                          </div>
                        </div>
                        <div className="font-mono-num text-xs font-bold text-[#F3CF65] inline-flex items-center gap-1 shrink-0">
                          <Coins className="w-3 h-3" />
                          {m.giftCoins.toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create Family Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#1A0A35] border border-[#D4AF37]/45 p-5 pb-safe space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#F3CF65]">Create Your Family</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#D9C6F8] mb-1">
                  Family Name *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={36}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="e.g. Royal Tigers"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D041E] border border-[#A855F7]/35 text-sm text-white placeholder-[#7C69A1] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#D9C6F8] mb-1">
                  Short Tag (optional, max 6 chars)
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value.toUpperCase())}
                  placeholder="e.g. RTG"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D041E] border border-[#A855F7]/35 text-sm text-white uppercase placeholder-[#7C69A1] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#D9C6F8] mb-1">
                  Motto / Description (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={200}
                  value={descDraft}
                  onChange={(e) => setDescDraft(e.target.value)}
                  placeholder="Gift daily & climb to #1 together!"
                  className="w-full p-3 rounded-xl bg-[#0D041E] border border-[#A855F7]/35 text-sm text-white placeholder-[#7C69A1] focus:outline-none focus:border-[#D4AF37] resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#D9C6F8] mb-1.5">Emblem</label>
                <div className="grid grid-cols-6 gap-2">
                  {EMBLEM_OPTIONS.map(({ id, label, Icon, grad }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setEmblemDraft(id)}
                      aria-label={label}
                      className={`h-11 rounded-xl bg-gradient-to-br ${grad} flex items-center justify-center transition-transform ${
                        emblemDraft === id ? 'ring-2 ring-[#F3CF65] scale-105' : 'opacity-65 hover:opacity-100'
                      }`}
                    >
                      <Icon className="w-5 h-5 text-white" />
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F59E0B] text-[#09080D] text-sm font-bold disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Create Family (Free)'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Family Detail Sheet */}
      {detailFamilyId && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setDetailFamilyId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg h-[90dvh] sm:h-[82dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#1A0A35] border border-[#D4AF37]/45 overflow-hidden shadow-2xl"
          >
            <div className="p-4 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
              {detailFamily ? (
                <div className="flex items-center gap-3 min-w-0">
                  <FamilyEmblemBadge emblem={detailFamily.emblem} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="font-display text-base font-bold text-white truncate">
                        {detailFamily.name}
                      </h2>
                      {detailFamily.tag && (
                        <span className="text-[10px] font-bold text-[#F3CF65] bg-[#D4AF37]/20 px-1.5 py-0.5 rounded shrink-0">
                          {detailFamily.tag}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#CBB6EB]">
                      {detailFamily.memberCount} members · {formatCompactCoins(detailFamily.giftCoins)} coins ({period})
                    </div>
                  </div>
                </div>
              ) : (
                <span className="text-sm font-bold text-[#F3CF65]">Family Members</span>
              )}
              <button
                type="button"
                onClick={() => setDetailFamilyId(null)}
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center text-white shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailFamily?.isMember && (
              <div className="px-3 sm:px-4 pt-3 pb-1 shrink-0">
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#120626] rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => setDetailSubTab('chat')}
                    className={`min-h-[34px] rounded-lg text-xs font-bold ${
                      detailSubTab === 'chat'
                        ? 'bg-gradient-to-r from-[#9333EA] to-[#C026D3] text-white'
                        : 'text-[#CBB6EB]'
                    }`}
                  >
                    Family Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailSubTab('members')}
                    className={`min-h-[34px] rounded-lg text-xs font-bold ${
                      detailSubTab === 'members'
                        ? 'bg-gradient-to-r from-[#9333EA] to-[#C026D3] text-white'
                        : 'text-[#CBB6EB]'
                    }`}
                  >
                    Members ({detailMembers.length})
                  </button>
                </div>
              </div>
            )}

            {detailFamily?.isMember && detailSubTab === 'chat' ? (
              <div className="flex-1 min-h-0 flex flex-col p-3 sm:p-4">
                <FamilyChatPanel
                  familyId={detailFamily.id}
                  familyName={detailFamily.name}
                  ownerId={detailFamily.ownerId}
                  userId={currentUserId}
                  memberCount={detailFamily.memberCount}
                  className="flex-1 min-h-0"
                  onOpenInvite={() => void openInviteFriendsModal(detailFamily)}
                  onNotify={onNotify}
                />
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
                {detailFamily?.description && (
                  <p className="text-xs text-[#E9D5FF] bg-white/5 rounded-xl p-3 border border-white/10">
                    {detailFamily.description}
                  </p>
                )}
                <>
                  <div className="text-[11px] font-bold text-[#F3CF65] uppercase tracking-wider pt-1">
                    Member Gift Ranking ({periodLabel})
                  </div>

                  {detailLoading ? (
                    <div className="py-6 text-center text-xs text-[#CBB6EB]">Loading members...</div>
                  ) : detailMembers.length === 0 ? (
                    <div className="py-6 text-center text-xs text-[#CBB6EB]">No members found.</div>
                  ) : (
                    <div className="space-y-2">
                      {detailMembers.map((m, idx) => (
                        <div
                          key={m.userId}
                          className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#120626] border border-white/10"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-6 text-center text-xs font-mono-num font-bold text-[#CBB6EB]">
                              #{idx + 1}
                            </span>
                            <img
                              src={m.avatarUrl || AVATAR_OPTIONS[0].url}
                              alt={m.displayName}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-full object-cover border border-[#D4AF37]/35 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-xs font-bold text-white truncate">{m.displayName}</span>
                                {m.role === 'owner' && (
                                  <span className="text-[9px] font-bold text-[#09080D] bg-[#F3CF65] px-1.5 py-0.5 rounded shrink-0">
                                    Founder
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-[#A78BFA]">
                                @{m.username} · {m.giftCount} gifts
                              </div>
                            </div>
                          </div>
                          <div className="font-mono-num text-xs font-bold text-[#F3CF65] inline-flex items-center gap-1 shrink-0">
                            <Coins className="w-3 h-3" />
                            {m.giftCoins.toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              </div>
            )}

            {detailFamily && (
              <div className="p-4 border-t border-white/10 pb-safe shrink-0 flex gap-2">
                {detailFamily.isMember ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void openInviteFriendsModal(detailFamily)}
                      className="flex-1 min-h-[42px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F59E0B] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <UserPlus className="w-4 h-4" />
                      Add Friends
                    </button>
                    <button
                      type="button"
                      disabled={busyFamilyId === detailFamily.id}
                      onClick={() => void handleLeave(detailFamily)}
                      className="min-h-[42px] px-4 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <LogOut className="w-4 h-4" />
                      Leave
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busyFamilyId === detailFamily.id}
                    onClick={() => void handleJoin(detailFamily)}
                    className="flex-1 min-h-[42px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F59E0B] text-[#09080D] text-xs font-bold"
                  >
                    {busyFamilyId === detailFamily.id ? 'Joining...' : `Join ${detailFamily.name} & Chat`}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Friends to Family Modal */}
      {inviteModalFamily && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setInviteModalFamily(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[82dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#1A0A35] border border-[#D4AF37]/45 overflow-hidden shadow-2xl"
          >
            <div className="p-4 border-b border-white/10 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-[#F3CF65] truncate">
                  Add Friends to {inviteModalFamily.name}
                </h3>
                <p className="text-[11px] text-[#CBB6EB]">
                  Invite your friends so they can join and message in Family Chat
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInviteModalFamily(null)}
                className="w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-white/10">
              <div className="relative">
                <Search className="w-4 h-4 text-[#A78BFA] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={inviteSearch}
                  onChange={(e) => setInviteSearch(e.target.value)}
                  placeholder="Search friend name or @username..."
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#0D041E] border border-[#A855F7]/30 text-xs text-white placeholder-[#7C69A1] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2 pb-safe">
              {loadingInviteFriends ? (
                <div className="py-8 text-center text-xs text-[#CBB6EB]">Loading friends...</div>
              ) : (
                inviteFriends
                  .filter((f) => {
                    const q = inviteSearch.trim().toLowerCase();
                    if (!q) return true;
                    return f.displayName.toLowerCase().includes(q) || f.username.toLowerCase().includes(q);
                  })
                  .map((f) => {
                    const alreadyMember = inviteExistingIds.has(f.id);
                    const invited = invitedIds.has(f.id);
                    return (
                      <div
                        key={f.id}
                        className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#120626] border border-white/10"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={f.avatarUrl || AVATAR_OPTIONS[0].url}
                            alt={f.displayName}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover border border-[#D4AF37]/35 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{f.displayName}</div>
                            <div className="text-[10px] text-[#A78BFA] truncate">
                              @{f.username}
                              {f.isFollowing && f.isFollower
                                ? ' · Friend'
                                : f.isFollowing
                                  ? ' · Following'
                                  : f.isFollower
                                    ? ' · Follower'
                                    : ''}
                            </div>
                          </div>
                        </div>

                        {alreadyMember ? (
                          <span className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-semibold text-[#CBB6EB] shrink-0">
                            Member
                          </span>
                        ) : invited ? (
                          <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-bold text-emerald-300 inline-flex items-center gap-1 shrink-0">
                            <Check className="w-3 h-3" />
                            Invited
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={invitingUid === f.id}
                            onClick={() => void handleSendFamilyInvite(f)}
                            className="min-h-[32px] px-3 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D] text-[11px] font-bold shrink-0"
                          >
                            {invitingUid === f.id ? '...' : 'Add'}
                          </button>
                        )}
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
