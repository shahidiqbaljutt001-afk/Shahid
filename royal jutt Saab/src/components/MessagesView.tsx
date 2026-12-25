import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Bell,
  Check,
  CheckCheck,
  Film,
  Flag,
  Headphones,
  Image as ImageIcon,
  Lock,
  Megaphone,
  MessageSquare,
  Mic,
  MoreVertical,
  Pin,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Smile,
  Square,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  blockUserApi,
  createAnnouncementApi,
  deleteAnnouncementApi,
  deleteConversationApi,
  deleteDirectMessageApi,
  fetchAnnouncementsApi,
  fetchBlockedUsersApi,
  fetchMessagesInboxApi,
  fetchMessageThreadApi,
  fetchSocialDirectoryApi,
  markAnnouncementsReadApi,
  markConversationReadApi,
  sendDirectMessageApi,
  submitSafetyReportApi,
  toggleFollowUserApi,
  unblockUserApi,
  updateDmPrivacyApi,
  uploadDmMediaApi,
  type DmThreadState,
} from '../services/api';
import { validateChatMediaFile } from '../services/mediaUtils';
import { getStickerById, ROYAL_EMOJIS, ROYAL_STICKERS } from '../shared/chatStickers';
import type {
  BlockedUserItem,
  CoinTransactionRecord,
  DirectMessageRecord,
  DmPrivacySetting,
  GlobalAnnouncementRecord,
  InboxConversation,
  PublicUser,
  SocialFriendItem,
  UserProfile,
} from '../shared/types';
import { AvatarWithFrame } from './AvatarWithFrame';

interface MessagesViewProps {
  user: UserProfile | null;
  openPeerId?: string | null;
  onPeerOpened?: () => void;
  onThreadActiveChange?: (active: boolean) => void;
  onRequireAuth: (afterAuth?: () => void) => void;
  onUnreadChanged?: (count: number) => void;
  onNotify: (msg: string) => void;
}

const PRIVACY_OPTIONS: Array<{ id: DmPrivacySetting; label: string; desc: string }> = [
  { id: 'everyone', label: 'Everyone', desc: 'Any member can send you a message' },
  { id: 'following', label: 'People I Follow', desc: 'Only members you follow can message you' },
  { id: 'mutual', label: 'Mutual Friends', desc: 'Only members who follow each other' },
  { id: 'nobody', label: 'No One', desc: 'Pause all new private messages' },
];

const REPORT_REASONS = [
  'Harassment or bullying',
  'Spam or scam links',
  'Inappropriate photo or video',
  'Impersonation',
  'Other safety concern',
];

const QUICK_HELLO_PROMPTS = [
  { label: 'Hello 👋', text: 'Hello! 👋' },
  { label: 'Assalam-o-Alaikum', text: 'Assalam-o-Alaikum! Kaise ho? 🤝' },
  { label: 'Voice Chat 🎤', text: 'Voice chat pe baat karein? 🎤' },
  { label: 'Join Room 👑', text: 'Meri Royal Jutt voice room mein aao! 👑' },
];

function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString(undefined, { month: '2-digit', day: '2-digit' });
  } catch {
    return '';
  }
}

function formatDuration(sec?: number | null): string {
  if (!sec || !Number.isFinite(sec)) return '0:00';
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  user,
  openPeerId,
  onPeerOpened,
  onThreadActiveChange,
  onRequireAuth,
  onUnreadChanged,
  onNotify,
}) => {
  const [tab, setTab] = useState<'inbox' | 'following' | 'friends'>('inbox');
  const [conversations, setConversations] = useState<InboxConversation[]>([]);
  const [notifications, setNotifications] = useState<CoinTransactionRecord[]>([]);
  const [supportPeer, setSupportPeer] = useState<PublicUser | null>(null);
  const [unreadAnnouncementsCount, setUnreadAnnouncementsCount] = useState(0);
  const [latestAnnouncement, setLatestAnnouncement] = useState<GlobalAnnouncementRecord | null>(null);
  const [dmPrivacy, setDmPrivacy] = useState<DmPrivacySetting>('everyone');
  const [showNotifs, setShowNotifs] = useState(false);

  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserItem[]>([]);
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  const [showAnnouncements, setShowAnnouncements] = useState(false);
  const [announcements, setAnnouncements] = useState<GlobalAnnouncementRecord[]>([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(false);

  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastText, setBroadcastText] = useState('');
  const [broadcastPinned, setBroadcastPinned] = useState(true);
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  const [friends, setFriends] = useState<SocialFriendItem[]>([]);
  const [friendSearch, setFriendSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const [activePeer, setActivePeer] = useState<PublicUser | null>(null);
  const [dmState, setDmState] = useState<DmThreadState | null>(null);
  const [thread, setThread] = useState<DirectMessageRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingLabel, setUploadingLabel] = useState<string | null>(null);

  const [showPeerMenu, setShowPeerMenu] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [pickerTab, setPickerTab] = useState<'emoji' | 'stickers'>('emoji');
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  // Report & Delete confirmation modals
  const [reportTarget, setReportTarget] = useState<{
    userId: string;
    name: string;
    messageId?: string | null;
  } | null>(null);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportNote, setReportNote] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'message' | 'conversation';
    id: string;
    label: string;
  } | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const activePeerRef = useRef<PublicUser | null>(null);
  const showAnnouncementsRef = useRef(false);
  const onUnreadChangedRef = useRef(onUnreadChanged);
  const hasLoadedInboxRef = useRef(false);
  const userId = user?.id ?? null;

  useEffect(() => {
    onUnreadChangedRef.current = onUnreadChanged;
  }, [onUnreadChanged]);

  useEffect(() => {
    activePeerRef.current = activePeer;
  }, [activePeer]);

  useEffect(() => {
    showAnnouncementsRef.current = showAnnouncements;
  }, [showAnnouncements]);

  useEffect(() => {
    hasLoadedInboxRef.current = false;
  }, [userId, onNotify]);

  useEffect(() => {
    onThreadActiveChange?.(Boolean(activePeer) || showAnnouncements);
    return () => onThreadActiveChange?.(false);
  }, [activePeer, showAnnouncements, onThreadActiveChange]);

  const isStaffBroadcaster = Boolean(
    user && (user.role === 'super_admin' || user.role === 'admin')
  );

  const stopRecordingTracks = useCallback(() => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const rec = mediaRecorderRef.current;
    if (rec && rec.stream) {
      rec.stream.getTracks().forEach((t) => t.stop());
    }
    mediaRecorderRef.current = null;
    setRecording(false);
    setRecordSeconds(0);
  }, []);

  useEffect(() => {
    return () => {
      stopRecordingTracks();
    };
  }, [stopRecordingTracks]);

  const loadInbox = useCallback(async (showSpinner = false) => {
    if (!userId) return;
    if (showSpinner || !hasLoadedInboxRef.current) {
      setLoading(true);
    }
    try {
      const res = await fetchMessagesInboxApi();
      setConversations(res.conversations);
      setNotifications(res.notifications);
      setSupportPeer(res.supportPeer);
      setUnreadAnnouncementsCount(res.unreadAnnouncementsCount);
      setLatestAnnouncement(res.latestAnnouncement);
      setDmPrivacy(res.dmPrivacy || 'everyone');
      hasLoadedInboxRef.current = true;
      onUnreadChangedRef.current?.(res.unreadCount);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load your inbox.');
    } finally {
      setLoading(false);
    }
  }, [userId, onNotify]);

  const loadBlocks = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await fetchBlockedUsersApi();
      setBlockedUsers(res.blocks);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load blocked users.');
    }
  }, [userId, onNotify]);

  const loadAnnouncements = useCallback(async (markRead = false) => {
    if (!userId) return;
    setLoadingAnnouncements(true);
    try {
      const res = await fetchAnnouncementsApi();
      setAnnouncements(res.announcements);
      if (res.announcements[0]) {
        setLatestAnnouncement(res.announcements[0]);
      }
      if (markRead && res.unreadCount > 0) {
        await markAnnouncementsReadApi(res.announcements.filter((a) => !a.isRead).map((a) => a.id));
        setAnnouncements((prev) => prev.map((a) => ({ ...a, isRead: true })));
        setUnreadAnnouncementsCount(0);
        void loadInbox(false);
      } else {
        setUnreadAnnouncementsCount(res.unreadCount);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load announcements.');
    } finally {
      setLoadingAnnouncements(false);
    }
  }, [userId, loadInbox, onNotify]);

  const loadFriends = useCallback(async (q = '') => {
    if (!userId) return;
    try {
      const res = await fetchSocialDirectoryApi(q);
      setFriends(res.users);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load members.');
    }
  }, [userId, onNotify]);

  const openThread = useCallback(async (peerId: string) => {
    if (!userId) {
      onRequireAuth();
      return;
    }
    try {
      const res = await fetchMessageThreadApi(peerId);
      setShowAnnouncements(false);
      setShowPeerMenu(false);
      setShowPicker(false);
      setActivePeer(res.peer);
      setDmState(res.dmState || null);
      setThread(res.messages);
      void markConversationReadApi(peerId)
        .then(() => loadInbox(false))
        .catch((err) => onNotify(err instanceof Error ? err.message : 'Unable to mark the chat as read.'));
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      void loadInbox(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to open chat.');
    }
  }, [userId, onRequireAuth, onNotify, loadInbox]);

  const openThreadWithGreeting = useCallback(async (peerId: string, greetingText?: string) => {
    await openThread(peerId);
    if (greetingText && userId) {
      try {
        const res = await sendDirectMessageApi(peerId, { messageType: 'text', text: greetingText });
        setThread((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
        void loadInbox(false);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Unable to send greeting.');
      }
    }
  }, [openThread, userId, loadInbox, onNotify]);

  useEffect(() => {
    if (!userId) return;
    void loadInbox(true);
    void loadFriends('');
  }, [userId, loadInbox, loadFriends]);

  useEffect(() => {
    const peerId = activePeer?.id;
    if (!userId || !peerId) return;
    const timer = window.setInterval(() => {
      void fetchMessageThreadApi(peerId)
        .then((res) => {
          setThread(res.messages);
          if (res.dmState) setDmState(res.dmState);
        })
        .catch(() => {});
    }, 4000);
    return () => window.clearInterval(timer);
  }, [userId, activePeer?.id]);

  useEffect(() => {
    if (!userId) return;
    const timer = window.setInterval(() => {
      void loadInbox(false);
    }, 25000);
    return () => window.clearInterval(timer);
  }, [userId, loadInbox]);

  useEffect(() => {
    if (!userId || !openPeerId) return;
    void openThread(openPeerId);
    onPeerOpened?.();
  }, [userId, openPeerId, openThread, onPeerOpened]);

  useEffect(() => {
    if (!userId || (tab !== 'friends' && tab !== 'following')) return;
    const t = window.setTimeout(() => void loadFriends(tab === 'friends' ? friendSearch : ''), 220);
    return () => clearTimeout(t);
  }, [friendSearch, tab, userId, loadFriends]);

  const openAnnouncements = async () => {
    setActivePeer(null);
    setShowAnnouncements(true);
    await loadAnnouncements(true);
  };

  const deliverMessage = async (payload: {
    messageType: 'text' | 'image' | 'video' | 'voice' | 'sticker';
    text?: string;
    mediaUrl?: string | null;
    mediaMime?: string | null;
    mediaSize?: number | null;
    mediaFilename?: string | null;
    stickerId?: string | null;
    durationSec?: number | null;
  }) => {
    if (!activePeer || !userId) return;
    setSending(true);
    try {
      const res = await sendDirectMessageApi(activePeer.id, payload);
      setThread((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
      void loadInbox(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Message failed to send.');
    } finally {
      setSending(false);
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePeer || !draft.trim() || sending) return;
    const text = draft.trim();
    setDraft('');
    setShowPicker(false);
    await deliverMessage({ messageType: 'text', text });
  };

  const handleSendSticker = async (stickerId: string, label: string) => {
    setShowPicker(false);
    await deliverMessage({ messageType: 'sticker', stickerId, text: label });
  };

  const handleMediaFileSelected = async (
    file: File | undefined,
    expectedKind: 'image' | 'video'
  ) => {
    if (!file || !activePeer || !userId) return;
    const check = validateChatMediaFile(file, expectedKind);
    if (!check.ok) {
      onNotify(check.error);
      return;
    }
    setUploadingLabel(expectedKind === 'image' ? 'Uploading photo...' : 'Uploading video...');
    try {
      const uploaded = await uploadDmMediaApi(activePeer.id, file, check.kind);

      await deliverMessage({
        messageType: check.kind,
        text: '',
        mediaUrl: uploaded.url,
        mediaMime: uploaded.mimeType || (check.kind === 'image' ? 'image/jpeg' : check.mime),
        mediaSize: file.size,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send media.');
    } finally {
      setUploadingLabel(null);
      if (photoInputRef.current) photoInputRef.current.value = '';
      if (videoInputRef.current) videoInputRef.current.value = '';
    }
  };

  const handleStartVoiceRecording = async () => {
    if (!activePeer || recording || sending) return;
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
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recordChunksRef.current = [];
      recordStartRef.current = Date.now();
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const durationSec = Math.max(1, (Date.now() - recordStartRef.current) / 1000);
        const rawType = (recorder.mimeType || 'audio/webm').split(';')[0];
        const blob = new Blob(recordChunksRef.current, { type: rawType });
        stopRecordingTracks();
        if (blob.size < 200) return;

        const fileLike = Object.assign(blob, {
          name: `voice_${Date.now()}.${rawType.includes('mp4') ? 'm4a' : rawType.includes('ogg') ? 'ogg' : 'webm'}`,
        });
        const check = validateChatMediaFile(fileLike, 'voice');
        if (!check.ok) {
          onNotify(check.error);
          return;
        }
        setUploadingLabel('Sending voice message...');
        try {
          if (!userId) throw new Error('Sign in before sending a voice message.');
          const uploaded = await uploadDmMediaApi(activePeer.id, fileLike, check.kind);
          await deliverMessage({
            messageType: 'voice',
            text: '',
            mediaUrl: uploaded.url,
            mediaMime: uploaded.mimeType || (check.kind === 'image' ? 'image/jpeg' : check.mime),
            mediaSize: fileLike.size,
            mediaFilename: fileLike.name,
            durationSec,
          });
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Unable to send voice message.');
        } finally {
          setUploadingLabel(null);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          const next = s + 1;
          if (next >= 60 && mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
          }
          return next;
        });
      }, 1000);
    } catch {
      onNotify('Microphone permission denied. Allow microphone access to send voice messages.');
      stopRecordingTracks();
    }
  };

  const handleCancelVoiceRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec) {
      rec.onstop = null;
      if (rec.state !== 'inactive') rec.stop();
    }
    stopRecordingTracks();
  };

  const handleStopAndSendVoice = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  };

  const handleFollowToggle = async (targetId: string) => {
    try {
      const res = await toggleFollowUserApi(targetId);
      setFriends((prev) => prev.map((f) => (f.id === targetId ? { ...f, isFollowing: res.following } : f)));
      if (activePeer?.id === targetId) {
        const refreshed = await fetchMessageThreadApi(targetId);
        setDmState(refreshed.dmState || null);
      }
      void loadInbox(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update follow status.');
    }
  };

  const handleBlockToggle = async (peerId: string, currentlyBlocked: boolean) => {
    try {
      if (currentlyBlocked) {
        await unblockUserApi(peerId);
        onNotify('Member unblocked.');
      } else {
        await blockUserApi(peerId);
        onNotify('Member blocked. They can no longer message you.');
      }
      setShowPeerMenu(false);
      if (activePeer?.id === peerId) {
        const refreshed = await fetchMessageThreadApi(peerId);
        setDmState(refreshed.dmState || null);
      }
      void loadBlocks();
      void loadInbox(false);
      void loadFriends(tab === 'friends' ? friendSearch : '');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleConfirmDeleteExecute = async () => {
    if (!confirmDelete) return;
    const item = confirmDelete;
    setConfirmDelete(null);
    try {
      if (item.kind === 'message') {
        if (!activePeer) throw new Error('Open the conversation before deleting a message.');
        const { deletedAt } = await deleteDirectMessageApi(item.id, activePeer.id);
        setThread((prev) =>
          prev.map((m) =>
            m.id === item.id ? { ...m, deletedAt, text: '', mediaUrl: null, stickerId: null } : m
          )
        );
        onNotify('Message deleted.');
      } else {
        await deleteConversationApi(item.id);
        setConversations((prev) => prev.filter((c) => c.peerId !== item.id));
        if (activePeer?.id === item.id) {
          setActivePeer(null);
          setThread([]);
        }
        onNotify('Conversation deleted.');
      }
      void loadInbox(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete.');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    const reasonText = reportNote.trim() ? `${reportReason} — ${reportNote.trim()}` : reportReason;
    setSubmittingReport(true);
    try {
      await submitSafetyReportApi({
        targetUserId: reportTarget.userId,
        targetName: reportTarget.name,
        messageId: reportTarget.messageId || null,
        reason: reasonText,
      });
      setReportTarget(null);
      setReportNote('');
      onNotify('Report submitted to the Owner safety team.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleSavePrivacy = async (next: DmPrivacySetting) => {
    setSavingPrivacy(true);
    try {
      await updateDmPrivacyApi(next);
      setDmPrivacy(next);
      onNotify('Message privacy updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save privacy setting.');
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastText.trim()) return;
    setSendingBroadcast(true);
    try {
      const { announcement } = await createAnnouncementApi({
        title: broadcastTitle.trim() || 'Official Announcement',
        text: broadcastText.trim(),
        isPinned: broadcastPinned,
      });
      setAnnouncements((prev) => [announcement, ...prev]);
      setLatestAnnouncement(announcement);
      setBroadcastTitle('');
      setBroadcastText('');
      setShowBroadcastModal(false);
      onNotify('Broadcast sent to all members.');
      void loadInbox(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send announcement.');
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleDeleteAnnouncement = async (announcementId: string) => {
    try {
      await deleteAnnouncementApi(announcementId);
      setAnnouncements((prev) => prev.filter((a) => a.id !== announcementId));
      onNotify('Announcement deleted.');
      void loadInbox(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete announcement.');
    }
  };

  if (!user || !userId) {
    return (
      <div className="min-h-[75vh] bg-gradient-to-b from-[#2A0E52] via-[#1B0738] to-[#0F0424] px-4 py-12 flex flex-col items-center justify-center text-center">
        <div className="w-16 h-16 rounded-2xl bg-[#7C3AED]/25 border border-[#D4AF37]/40 flex items-center justify-center mb-4">
          <MessageSquare className="w-8 h-8 text-[#F3CF65]" />
        </div>
        <h2 className="font-display text-2xl font-bold text-white mb-2">Inbox &amp; Private Chat</h2>
        <p className="text-sm text-[#D6CEE8]/80 max-w-xs mb-6">
          Sign in to send private messages, photos, videos, voice notes, and stickers in Royal Jutt.
        </p>
        <button
          type="button"
          onClick={() => onRequireAuth()}
          className="min-h-[44px] px-8 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D] text-sm font-bold shadow-lg"
        >
          Sign In
        </button>
      </div>
    );
  }

  // Official Announcements full view
  if (showAnnouncements) {
    return (
      <div className="min-h-[calc(100vh-4rem)] pb-24 flex flex-col bg-gradient-to-b from-[#2A0E52] via-[#180730] to-[#0F0424]">
        <div className="sticky top-0 z-20 px-4 py-3 bg-[#1A0836]/95 backdrop-blur-md border-b border-[#A855F7]/25 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowAnnouncements(false)}
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#FCD34D] to-[#D4AF37] flex items-center justify-center shrink-0">
            <Megaphone className="w-5 h-5 text-[#09080D]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white truncate">Official Announcements</div>
            <div className="text-[11px] text-[#F3CF65]">Broadcasts from Royal Jutt Staff</div>
          </div>
          {isStaffBroadcaster && (
            <button
              type="button"
              onClick={() => setShowBroadcastModal(true)}
              className="min-h-[36px] px-3 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D] text-xs font-bold shrink-0"
            >
              + New
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
          {loadingAnnouncements ? (
            <div className="text-center text-xs text-[#C4B5FD] py-10">Loading announcements...</div>
          ) : announcements.length === 0 ? (
            <div className="text-center py-12 space-y-2">
              <Megaphone className="w-10 h-10 text-[#F3CF65]/50 mx-auto" />
              <div className="text-sm text-[#D6CEE8]">No announcements yet.</div>
            </div>
          ) : (
            announcements.map((a) => (
              <div
                key={a.id}
                className={`rounded-2xl p-4 border ${
                  a.isPinned
                    ? 'bg-gradient-to-br from-[#3A195E]/90 to-[#200B3C]/90 border-[#F3CF65]/50'
                    : 'bg-[#1D0B38]/85 border-[#A855F7]/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {a.isPinned && <Pin className="w-3.5 h-3.5 text-[#F3CF65] shrink-0" />}
                    <span className="text-sm font-bold text-[#FEF08A] truncate">{a.title}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] text-[#C4B5FD]">{formatShortTime(a.createdAt)}</span>
                    {isStaffBroadcaster && (a.senderId === userId || user.role === 'super_admin') && (
                      <button
                        type="button"
                        onClick={() => handleDeleteAnnouncement(a.id)}
                        className="w-7 h-7 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 flex items-center justify-center"
                        title="Delete announcement"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-sm text-white/95 whitespace-pre-wrap leading-relaxed">{a.text}</p>
                <div className="mt-2.5 pt-2 border-t border-white/10 text-[11px] text-[#C4B5FD] flex items-center justify-between">
                  <span>Posted by {a.senderName}</span>
                  <span className="uppercase text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#F3CF65]/20 text-[#F3CF65]">
                    {a.senderRole === 'super_admin' ? 'Owner' : 'Admin'}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // Active Private Chat View
  if (activePeer) {
    const canSend = dmState ? dmState.allowed : true;
    const isBlockedByMe = Boolean(dmState?.isBlockedByMe);
    const isFollowingPeer = Boolean(dmState?.isFollowing);

    return (
      <div className="h-[calc(100dvh-3.5rem)] md:h-[calc(100dvh-4rem)] flex flex-col bg-gradient-to-b from-[#2A0E52] via-[#180730] to-[#0F0424] relative overflow-hidden">
        {/* Hidden gallery inputs */}
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handleMediaFileSelected(e.target.files?.[0], 'image')}
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/*"
          className="hidden"
          onChange={(e) => void handleMediaFileSelected(e.target.files?.[0], 'video')}
        />

        {/* Header */}
        <div className="shrink-0 z-20 px-3 py-2.5 bg-[#1A0836]/95 backdrop-blur-md border-b border-[#A855F7]/25 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              handleCancelVoiceRecording();
              setActivePeer(null);
              setShowPeerMenu(false);
              setShowPicker(false);
              void loadInbox(false);
            }}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white shrink-0"
            aria-label="Back to Inbox"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <AvatarWithFrame
            avatarUrl={activePeer.avatarUrl}
            displayName={activePeer.displayName}
            frameMeta={activePeer.activeFrameMeta}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white truncate flex items-center gap-1.5">
              <span className="truncate">{activePeer.displayName}</span>
              {activePeer.role === 'super_admin' && (
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#D4AF37] text-[#09080D] shrink-0">
                  OWNER
                </span>
              )}
            </div>
            <div className="text-[11px] text-[#C4B5FD] truncate">
              @{activePeer.username}
              {dmState?.isFollowing && dmState?.isFollower ? ' · Mutual friends' : dmState?.isFollowing ? ' · Following' : ''}
            </div>
          </div>

          {activePeer.role !== 'super_admin' && (
            <button
              type="button"
              onClick={() => void handleFollowToggle(activePeer.id)}
              className={`min-h-[32px] px-2.5 rounded-full text-[11px] font-bold flex items-center gap-1 shrink-0 ${
                isFollowingPeer
                  ? 'bg-white/10 text-[#E9D5FF]'
                  : 'bg-[#A855F7] text-white'
              }`}
            >
              {isFollowingPeer ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isFollowingPeer ? 'Following' : 'Follow'}</span>
            </button>
          )}

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setShowPeerMenu((v) => !v)}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
              aria-label="Conversation options"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {showPeerMenu && (
              <div className="absolute right-0 mt-1.5 w-48 rounded-2xl bg-[#1F0B3F] border border-[#A855F7]/40 shadow-2xl overflow-hidden z-40">
                {activePeer.role !== 'super_admin' && (
                  <button
                    type="button"
                    onClick={() => void handleBlockToggle(activePeer.id, isBlockedByMe)}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-2"
                  >
                    <Ban className="w-3.5 h-3.5 text-amber-400" />
                    {isBlockedByMe ? 'Unblock User' : 'Block User'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowPeerMenu(false);
                    setReportTarget({ userId: activePeer.id, name: activePeer.displayName });
                    setReportReason(REPORT_REASONS[0]);
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-2"
                >
                  <Flag className="w-3.5 h-3.5 text-rose-400" />
                  Report User
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPeerMenu(false);
                    setConfirmDelete({
                      kind: 'conversation',
                      id: activePeer.id,
                      label: `Delete your conversation with ${activePeer.displayName}?`,
                    });
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-rose-300 hover:bg-rose-500/15 flex items-center gap-2 border-t border-white/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Conversation
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Messages Scroll Area */}
        <div
          className="flex-1 overflow-y-auto px-3 py-4 space-y-2.5"
          onClick={() => {
            if (showPeerMenu) setShowPeerMenu(false);
          }}
        >
          {thread.length === 0 ? (
            <div className="text-center text-xs text-[#C4B5FD]/85 py-10 space-y-3">
              <MessageSquare className="w-9 h-9 text-[#F3CF65]/70 mx-auto" />
              <div className="text-sm font-bold text-white">Say Hello to {activePeer.displayName}! 👋</div>
              <div className="text-[11px] text-[#C4B5FD]/70 max-w-xs mx-auto">
                Tap a quick greeting below, send a message, or press the Mic button for voice chat.
              </div>
              {canSend && (
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {QUICK_HELLO_PROMPTS.map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      disabled={sending}
                      onClick={() => void deliverMessage({ messageType: 'text', text: q.text })}
                      className="px-3.5 py-2 rounded-full bg-[#7C3AED]/35 hover:bg-[#9333EA]/50 border border-[#F3CF65]/40 text-xs font-bold text-[#FEF08A]"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            thread.map((m) => {
              const mine = m.senderId === userId;
              const isDeleted = Boolean(m.deletedAt);
              const msgType = m.messageType || 'text';
              const sticker = msgType === 'sticker' ? getStickerById(m.stickerId) : null;
              const status = m.readAt ? 'read' : m.status === 'sent' ? 'sent' : 'delivered';

              return (
                <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'} group`}>
                  <div className={`max-w-[82%] sm:max-w-[70%] flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`rounded-2xl overflow-hidden ${
                        isDeleted
                          ? 'bg-white/5 border border-white/10 text-[#C4B5FD]/60 italic px-3.5 py-2 text-xs'
                          : msgType === 'sticker'
                            ? 'bg-transparent p-1'
                            : mine
                              ? 'bg-gradient-to-br from-[#9333EA] to-[#6B21A8] text-white rounded-br-sm'
                              : 'bg-[#2A104E] border border-[#A855F7]/25 text-white rounded-bl-sm'
                      }`}
                    >
                      {isDeleted ? (
                        <span>Message deleted</span>
                      ) : msgType === 'sticker' && sticker ? (
                        <div className={`px-4 py-3 rounded-2xl bg-gradient-to-br ${sticker.accent} shadow-lg flex flex-col items-center`}>
                          <span className="text-4xl leading-none">{sticker.emoji}</span>
                          <span className="text-[10px] font-bold text-white/95 mt-1">{sticker.label}</span>
                        </div>
                      ) : msgType === 'image' && m.mediaUrl ? (
                        <button
                          type="button"
                          onClick={() => setLightboxImage(m.mediaUrl || null)}
                          className="block text-left"
                        >
                          <img
                            src={m.mediaUrl}
                            alt="Shared photo"
                            className="max-w-[240px] max-h-[300px] w-full object-cover rounded-xl"
                            loading="lazy"
                          />
                          {m.text && <div className="px-3 py-1.5 text-sm break-words">{m.text}</div>}
                        </button>
                      ) : msgType === 'video' && m.mediaUrl ? (
                        <div className="p-1.5">
                          <video
                            src={m.mediaUrl}
                            controls
                            playsInline
                            preload="metadata"
                            className="max-w-[260px] max-h-[320px] w-full rounded-xl bg-black"
                          />
                          {m.text && <div className="px-2 pt-1.5 text-sm break-words">{m.text}</div>}
                        </div>
                      ) : msgType === 'voice' && m.mediaUrl ? (
                        <div className="px-3 py-2 flex flex-col gap-1 min-w-[210px]">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white/90">
                            <Mic className="w-3.5 h-3.5 text-[#F3CF65]" />
                            <span>Voice message</span>
                            {m.durationSec ? <span className="opacity-75">· {formatDuration(m.durationSec)}</span> : null}
                          </div>
                          <audio src={m.mediaUrl} controls preload="metadata" className="w-full h-8" />
                        </div>
                      ) : (
                        <div className="px-3.5 py-2 text-sm break-words whitespace-pre-wrap">{m.text}</div>
                      )}
                    </div>

                    {/* Meta row: time + delivery/read status + quick delete/report */}
                    <div className={`mt-1 flex items-center gap-1.5 px-1 text-[10px] ${mine ? 'text-[#E9D5FF]/70' : 'text-[#C4B5FD]/65'}`}>
                      <span>{formatShortTime(m.createdAt)}</span>
                      {mine && !isDeleted && (
                        status === 'read' ? (
                          <span title="Read" className="inline-flex"><CheckCheck className="w-3.5 h-3.5 text-[#F3CF65]" /></span>
                        ) : status === 'delivered' ? (
                          <span title="Delivered" className="inline-flex"><CheckCheck className="w-3.5 h-3.5 text-white/60" /></span>
                        ) : (
                          <span title="Sent" className="inline-flex"><Check className="w-3.5 h-3.5 text-white/50" /></span>
                        )
                      )}
                      {mine && !isDeleted && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              kind: 'message',
                              id: m.id,
                              label: 'Delete this message for everyone?',
                            })
                          }
                          className="opacity-70 hover:opacity-100 hover:text-rose-300 transition-opacity ml-0.5"
                          title="Delete message"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                      {!mine && !isDeleted && (
                        <button
                          type="button"
                          onClick={() => {
                            setReportTarget({
                              userId: activePeer.id,
                              name: activePeer.displayName,
                              messageId: m.id,
                            });
                            setReportReason(REPORT_REASONS[0]);
                          }}
                          className="opacity-65 hover:opacity-100 hover:text-rose-300 transition-opacity ml-0.5"
                          title="Report message"
                        >
                          <Flag className="w-3 h-3" />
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

        {/* Uploading Indicator */}
        {uploadingLabel && (
          <div className="shrink-0 px-4 py-1.5 bg-[#7C3AED]/25 border-t border-[#A855F7]/30 text-[11px] font-semibold text-[#F3CF65] flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#F3CF65] animate-pulse" />
            {uploadingLabel}
          </div>
        )}

        {/* Emoji / Sticker Drawer */}
        {showPicker && canSend && (
          <div className="shrink-0 bg-[#1B0838] border-t border-[#A855F7]/30 px-3 py-2.5 max-h-56 overflow-y-auto">
            <div className="flex items-center gap-2 mb-2">
              <button
                type="button"
                onClick={() => setPickerTab('emoji')}
                className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                  pickerTab === 'emoji' ? 'bg-[#D4AF37] text-[#09080D]' : 'bg-white/10 text-[#D6CEE8]'
                }`}
              >
                Emojis
              </button>
              <button
                type="button"
                onClick={() => setPickerTab('stickers')}
                className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                  pickerTab === 'stickers' ? 'bg-[#D4AF37] text-[#09080D]' : 'bg-white/10 text-[#D6CEE8]'
                }`}
              >
                Stickers
              </button>
              <button
                type="button"
                onClick={() => setShowPicker(false)}
                className="ml-auto w-7 h-7 rounded-full bg-white/10 text-white flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {pickerTab === 'emoji' ? (
              <div className="grid grid-cols-8 gap-1.5">
                {ROYAL_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setDraft((prev) => `${prev}${em}`)}
                    className="h-9 rounded-lg hover:bg-white/10 text-xl flex items-center justify-center"
                  >
                    {em}
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {ROYAL_STICKERS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => void handleSendSticker(s.id, s.label)}
                    className={`rounded-xl p-2 bg-gradient-to-br ${s.accent} flex flex-col items-center justify-center hover:scale-[1.03] transition-transform`}
                  >
                    <span className="text-2xl leading-none">{s.emoji}</span>
                    <span className="text-[10px] font-bold text-white mt-1 truncate w-full text-center">{s.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Composer / Restricted Banner */}
        <div className="shrink-0 px-2.5 py-2.5 pb-safe bg-[#1A0836] border-t border-[#A855F7]/25">
          {!canSend ? (
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-rose-950/40 border border-rose-500/30 text-xs text-rose-200">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="w-4 h-4 shrink-0 text-rose-300" />
                <span className="truncate">{dmState?.reason || 'Messaging is restricted.'}</span>
              </div>
              {isBlockedByMe && (
                <button
                  type="button"
                  onClick={() => void handleBlockToggle(activePeer.id, true)}
                  className="px-3 py-1 rounded-lg bg-[#D4AF37] text-[#09080D] text-[11px] font-bold shrink-0"
                >
                  Unblock
                </button>
              )}
            </div>
          ) : recording ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-rose-950/60 border border-rose-400/50">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-400 animate-pulse shrink-0" />
              <span className="text-xs font-bold text-white flex-1">Recording {formatDuration(recordSeconds)}</span>
              <button
                type="button"
                onClick={handleCancelVoiceRecording}
                className="px-3 py-1.5 rounded-full bg-white/10 text-xs text-white font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleStopAndSendVoice}
                className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D] text-xs font-bold flex items-center gap-1"
              >
                <Square className="w-3 h-3 fill-current" />
                Send
              </button>
            </div>
          ) : (
              <div className="space-y-2">
                {!recording && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                    {QUICK_HELLO_PROMPTS.map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        disabled={sending}
                        onClick={() => void deliverMessage({ messageType: 'text', text: q.text })}
                        className="px-2.5 py-1 rounded-full bg-[#2A104E] hover:bg-[#4C1D95] border border-[#A855F7]/35 text-[11px] font-semibold text-[#FEF08A] whitespace-nowrap shrink-0"
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                )}
                <form onSubmit={handleSendText} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={Boolean(uploadingLabel)}
                    className="w-9 h-9 rounded-full bg-[#2D1454] border border-[#A855F7]/40 hover:bg-white/20 text-[#FEF08A] flex items-center justify-center shrink-0"
                    title="Send picture"
                    aria-label="Send picture"
                  >
                    <ImageIcon className="w-4.5 h-4.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    disabled={Boolean(uploadingLabel)}
                    className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-[#E9D5FF] flex items-center justify-center shrink-0"
                    title="Send video"
                    aria-label="Send video"
                  >
                    <Film className="w-4.5 h-4.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPicker((v) => !v)}
                    className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-[#F3CF65] flex items-center justify-center shrink-0"
                    title="Emojis & Stickers"
                    aria-label="Emojis and Stickers"
                  >
                    <Smile className="w-4.5 h-4.5" />
                  </button>
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Type message or Hello..."
                    maxLength={1000}
                    className="flex-1 min-w-0 min-h-[40px] px-3.5 rounded-full bg-[#0F0424] border border-[#A855F7]/45 text-sm text-white placeholder-[#B6ACC8]/70 focus:outline-none focus:border-[#D4AF37]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleStartVoiceRecording()}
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
                    aria-label="Send message"
                    title="Send message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
          )}
        </div>

        {/* Lightbox for full-screen photo viewing */}
        {lightboxImage && (
          <div
            className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
            onClick={() => setLightboxImage(null)}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <img src={lightboxImage} alt="Preview" className="max-w-full max-h-[85vh] rounded-xl object-contain" />
          </div>
        )}

        {/* Report Modal */}
        {reportTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <form
              onSubmit={handleSubmitReport}
              className="w-full max-w-sm rounded-2xl bg-[#1A0836] border border-rose-400/40 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400" />
                  Report {reportTarget.messageId ? 'Message' : reportTarget.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="text-[#C4B5FD] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-1.5">
                {REPORT_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReportReason(r)}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs border transition-colors ${
                      reportReason === r
                        ? 'bg-rose-500/20 border-rose-400/60 text-white font-semibold'
                        : 'bg-[#0F0424] border-white/10 text-[#D6CEE8]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <textarea
                value={reportNote}
                onChange={(e) => setReportNote(e.target.value)}
                rows={2}
                maxLength={200}
                placeholder="Optional details for the Owner..."
                className="w-full px-3 py-2 rounded-xl bg-[#0F0424] border border-white/15 text-xs text-white focus:outline-none focus:border-rose-400"
              />
              <button
                type="submit"
                disabled={submittingReport}
                className="w-full min-h-[42px] rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold"
              >
                {submittingReport ? 'Submitting...' : 'Submit Report'}
              </button>
            </form>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {confirmDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-xs rounded-2xl bg-[#1A0836] border border-[#A855F7]/40 p-5 space-y-4">
              <div className="text-sm font-bold text-white">{confirmDelete.label}</div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(null)}
                  className="flex-1 min-h-[40px] rounded-xl bg-white/10 text-xs font-bold text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmDeleteExecute()}
                  className="flex-1 min-h-[40px] rounded-xl bg-rose-500 text-xs font-bold text-white"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const followingList = friends.filter((f) => f.isFollowing);
  const currentPrivacyLabel = PRIVACY_OPTIONS.find((p) => p.id === dmPrivacy)?.label || 'Everyone';

  return (
    <div className="min-h-[calc(100vh-4rem)] pb-24 bg-gradient-to-b from-[#2A0E52] via-[#1B0738] to-[#0F0424] px-3 sm:px-6 pt-4">
      <div className="max-w-2xl mx-auto space-y-4">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-display text-xl font-extrabold text-white tracking-wide">INBOX</h1>
          <div className="flex items-center gap-2">
            {isStaffBroadcaster && (
              <button
                type="button"
                onClick={() => setShowBroadcastModal(true)}
                className="min-h-[36px] px-3 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D] text-xs font-bold flex items-center gap-1.5 shadow-lg"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>Broadcast</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowPrivacyModal(true);
                void loadBlocks();
              }}
              className="min-h-[36px] px-3 rounded-full bg-white/10 hover:bg-white/20 text-[#E9D5FF] text-xs font-semibold flex items-center gap-1.5"
              title="Message privacy & blocked users"
            >
              <Settings className="w-3.5 h-3.5 text-[#F3CF65]" />
              <span className="hidden sm:inline">{currentPrivacyLabel}</span>
            </button>
          </div>
        </div>

        {/* Sub-tabs: Inbox / Following / Members */}
        <div className="grid grid-cols-3 bg-[#16062E] p-1 rounded-full border border-[#A855F7]/25">
          {[
            { id: 'inbox', label: 'Inbox' },
            { id: 'following', label: `Following (${followingList.length})` },
            { id: 'friends', label: 'Members' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as 'inbox' | 'following' | 'friends')}
              className={`min-h-[38px] rounded-full text-xs font-bold transition-colors ${
                tab === t.id
                  ? 'bg-gradient-to-r from-[#A855F7] to-[#7C3AED] text-white'
                  : 'text-[#C4B5FD]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'inbox' ? (
          <div className="space-y-2.5">
            {/* Official Announcements */}
            <button
              type="button"
              onClick={() => void openAnnouncements()}
              className="w-full rounded-2xl bg-gradient-to-r from-[#3D1D66]/90 to-[#28104B]/90 border border-[#F3CF65]/40 p-3.5 flex items-center gap-3 text-left"
            >
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#FCD34D] to-[#D4AF37] flex items-center justify-center shrink-0">
                <Megaphone className="w-6 h-6 text-[#09080D]" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-[#FEF08A]">Official Announcements</div>
                <div className="text-xs text-[#E9D5FF]/85 truncate">
                  {latestAnnouncement
                    ? `${latestAnnouncement.title}: ${latestAnnouncement.text}`
                    : 'Broadcast messages from Staff'}
                </div>
              </div>
              {unreadAnnouncementsCount > 0 && (
                <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#FB7185] text-[10px] font-bold text-white flex items-center justify-center shrink-0">
                  {Math.min(99, unreadAnnouncementsCount)}
                </span>
              )}
            </button>

            {/* Coin Notifications */}
            <button
              type="button"
              onClick={() => setShowNotifs((v) => !v)}
              className="w-full rounded-2xl bg-gradient-to-r from-[#321258]/85 to-[#220B42]/85 border border-[#A855F7]/25 p-3.5 flex items-center gap-3 text-left"
            >
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#E879F9] to-[#7C3AED] flex items-center justify-center shrink-0">
                <Bell className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-white">Coin Notifications</div>
                <div className="text-xs text-[#C4B5FD] truncate">
                  {notifications[0] ? notifications[0].reason : 'Treasury alerts & rewards'}
                </div>
              </div>
              {notifications.length > 0 && (
                <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#A855F7] text-[10px] font-bold text-white flex items-center justify-center">
                  {Math.min(99, notifications.length)}
                </span>
              )}
            </button>

            {showNotifs && notifications.length > 0 && (
              <div className="rounded-2xl bg-[#16062E] border border-[#A855F7]/25 divide-y divide-white/5 overflow-hidden">
                {notifications.slice(0, 8).map((n) => (
                  <div key={n.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#E9D5FF] truncate">{n.reason}</span>
                    <span className={`font-mono-num font-bold shrink-0 ${n.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {n.amount >= 0 ? '+' : ''}{n.amount.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Official Support */}
            {supportPeer && (
              <button
                type="button"
                onClick={() => void openThread(supportPeer.id)}
                className="w-full rounded-2xl bg-gradient-to-r from-[#321258]/85 to-[#220B42]/85 border border-[#A855F7]/25 p-3.5 flex items-center gap-3 text-left"
              >
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#60A5FA] to-[#6366F1] flex items-center justify-center shrink-0">
                  <Headphones className="w-6 h-6 text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-white">Official Support</div>
                  <div className="text-xs text-[#C4B5FD] truncate">Help &amp; Owner Support</div>
                </div>
              </button>
            )}

            {/* Private Conversations */}
            <div className="pt-2 flex items-center justify-between px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#C4B5FD]/80">
                Direct Messages ({conversations.length})
              </span>
            </div>

            {loading ? (
              <div className="text-center text-xs text-[#C4B5FD] py-8">Loading conversations...</div>
            ) : conversations.length === 0 ? (
              <div className="rounded-2xl bg-[#190734]/75 border border-[#A855F7]/20 p-8 text-center space-y-3">
                <MessageSquare className="w-10 h-10 text-[#A855F7]/50 mx-auto" />
                <div className="text-sm font-bold text-white">No private chats yet</div>
                <p className="text-xs text-[#C4B5FD]">
                  Message people you follow or browse Members to start a conversation.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('following')}
                  className="min-h-[40px] px-5 rounded-full bg-[#A855F7] text-white text-xs font-bold"
                >
                  Browse Following
                </button>
              </div>
            ) : (
              conversations.map((c) => (
                <div
                  key={c.peerId}
                  className="rounded-2xl bg-gradient-to-r from-[#321258]/85 to-[#220B42]/85 border border-[#A855F7]/25 p-3 flex items-center gap-3 hover:border-[#F3CF65]/40 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => void openThread(c.peerId)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left"
                  >
                    <AvatarWithFrame
                      avatarUrl={c.avatarUrl}
                      displayName={c.displayName}
                      frameMeta={c.activeFrameMeta}
                      size="md"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white truncate">{c.displayName}</span>
                        <span className="text-[10px] text-[#C4B5FD] shrink-0">{formatShortTime(c.lastAt)}</span>
                      </div>
                      <div className="text-[11px] text-[#C4B5FD]/75 truncate">@{c.username}</div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <span className="text-xs text-[#E9D5FF]/85 truncate">
                          {c.lastSenderId === userId ? 'You: ' : ''}
                          {c.lastText}
                        </span>
                        {c.unreadCount > 0 && (
                          <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#FB7185] text-[10px] font-bold text-white flex items-center justify-center shrink-0">
                            {Math.min(99, c.unreadCount)}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDelete({
                        kind: 'conversation',
                        id: c.peerId,
                        label: `Delete your conversation with ${c.displayName}?`,
                      })
                    }
                    className="w-8 h-8 rounded-full bg-white/5 hover:bg-rose-500/20 text-[#C4B5FD] hover:text-rose-300 flex items-center justify-center shrink-0"
                    title="Delete conversation"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {tab === 'friends' && (
              <div className="relative">
                <Search className="w-4 h-4 text-[#C4B5FD] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={friendSearch}
                  onChange={(e) => setFriendSearch(e.target.value)}
                  placeholder="Search member name or @username..."
                  className="w-full min-h-[42px] pl-10 pr-4 rounded-full bg-[#16062E] border border-[#A855F7]/30 text-sm text-white placeholder-[#B6ACC8]/60 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            )}

            {(tab === 'following' ? followingList : friends).length === 0 ? (
              <div className="rounded-2xl bg-[#190734]/75 border border-[#A855F7]/20 p-8 text-center text-xs text-[#C4B5FD]">
                {tab === 'following'
                  ? 'You are not following anyone yet. Open Members to follow and message friends.'
                  : 'No members found.'}
              </div>
            ) : (
              (tab === 'following' ? followingList : friends).map((f) => (
                <div
                  key={f.id}
                  className="rounded-2xl bg-[#220B42]/90 border border-[#A855F7]/25 p-3 flex items-center gap-3"
                >
                  <AvatarWithFrame
                    avatarUrl={f.avatarUrl}
                    displayName={f.displayName}
                    frameMeta={f.activeFrameMeta}
                    size="sm"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-white truncate">{f.displayName}</div>
                    <div className="text-[11px] text-[#C4B5FD] truncate">
                      @{f.username}
                      {f.isFollowing && f.isFollower ? ' · Mutual' : f.isFollower ? ' · Follows you' : ''}
                      {f.isBlocked ? ' · Blocked' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {f.canMessage !== false && (
                      <button
                        type="button"
                        onClick={() => void openThreadWithGreeting(f.id, 'Assalam-o-Alaikum! Hello 👋')}
                        className="min-h-[34px] px-2.5 rounded-full bg-white/10 hover:bg-white/20 text-[#FEF08A] text-xs font-bold shrink-0"
                        title="Send quick Hello"
                      >
                        Hello 👋
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void openThread(f.id)}
                      className={`min-h-[34px] px-3 rounded-full text-xs font-bold shrink-0 ${
                        f.canMessage === false
                          ? 'bg-white/10 text-[#C4B5FD]'
                          : 'bg-[#D4AF37] text-[#09080D]'
                      }`}
                    >
                      {f.canMessage === false ? 'Locked' : 'Chat'}
                    </button>
                    {f.role !== 'super_admin' && (
                      <button
                        type="button"
                        onClick={() => void handleFollowToggle(f.id)}
                        className={`min-h-[34px] px-2.5 rounded-full text-xs font-bold flex items-center gap-1 shrink-0 ${
                          f.isFollowing ? 'bg-white/10 text-[#E9D5FF]' : 'bg-[#A855F7] text-white'
                        }`}
                      >
                        {f.isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                        <span className="hidden sm:inline">{f.isFollowing ? 'Following' : 'Follow'}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Privacy & Blocked Users Modal */}
      {showPrivacyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl bg-[#1A0836] border border-[#D4AF37]/40 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#F3CF65]">Message Privacy</h3>
              <button
                type="button"
                onClick={() => setShowPrivacyModal(false)}
                className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#C4B5FD]">
                Who can message me
              </div>
              {PRIVACY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={savingPrivacy}
                  onClick={() => void handleSavePrivacy(opt.id)}
                  className={`w-full text-left px-3.5 py-3 rounded-xl border transition-colors ${
                    dmPrivacy === opt.id
                      ? 'bg-[#7C3AED]/30 border-[#F3CF65]/70'
                      : 'bg-[#0F0424] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{opt.label}</span>
                    {dmPrivacy === opt.id && <Check className="w-4 h-4 text-[#F3CF65]" />}
                  </div>
                  <div className="text-[11px] text-[#C4B5FD] mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#C4B5FD]">
                Blocked Users ({blockedUsers.length})
              </div>
              {blockedUsers.length === 0 ? (
                <div className="text-xs text-[#C4B5FD]/70 py-2">No blocked members.</div>
              ) : (
                blockedUsers.map((b) => (
                  <div
                    key={b.userId}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0F0424] border border-white/10"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img src={b.avatarUrl} alt={b.displayName} className="w-8 h-8 rounded-full object-cover" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{b.displayName}</div>
                        <div className="text-[10px] text-[#C4B5FD] truncate">@{b.username}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleBlockToggle(b.userId, true)}
                      className="px-3 py-1 rounded-lg bg-[#D4AF37] text-[#09080D] text-[11px] font-bold shrink-0"
                    >
                      Unblock
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Conversation Confirm Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-xs rounded-2xl bg-[#1A0836] border border-[#A855F7]/40 p-5 space-y-4">
            <div className="text-sm font-bold text-white">{confirmDelete.label}</div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="flex-1 min-h-[40px] rounded-xl bg-white/10 text-xs font-bold text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteExecute()}
                className="flex-1 min-h-[40px] rounded-xl bg-rose-500 text-xs font-bold text-white"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Staff Broadcast Modal */}
      {showBroadcastModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSendBroadcast}
            className="w-full max-w-md rounded-2xl bg-[#1A0836] border border-[#F3CF65]/50 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#F3CF65]">Send Global Announcement</h3>
              <button
                type="button"
                onClick={() => setShowBroadcastModal(false)}
                className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={broadcastTitle}
              onChange={(e) => setBroadcastTitle(e.target.value)}
              placeholder="Title (e.g. Royal Event Tonight!)"
              maxLength={80}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0F0424] border border-[#A855F7]/30 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
            />
            <textarea
              required
              value={broadcastText}
              onChange={(e) => setBroadcastText(e.target.value)}
              rows={4}
              maxLength={800}
              placeholder="Message everyone on Royal Jutt..."
              className="w-full p-3.5 rounded-xl bg-[#0F0424] border border-[#A855F7]/30 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
            />
            <label className="flex items-center gap-2 text-xs text-[#E9D5FF]">
              <input
                type="checkbox"
                checked={broadcastPinned}
                onChange={(e) => setBroadcastPinned(e.target.checked)}
                className="accent-[#D4AF37]"
              />
              Pin announcement at top
            </label>
            <button
              type="submit"
              disabled={sendingBroadcast}
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D] text-sm font-bold"
            >
              {sendingBroadcast ? 'Sending...' : 'Send to All Members'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
