import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Send,
  Share2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { RoomSummary, SocialFriendItem } from '../shared/types';
import { fetchSocialDirectoryApi, sendDirectMessageApi } from '../services/api';

interface RoomShareModalProps {
  open: boolean;
  room: RoomSummary;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const RoomShareModal: React.FC<RoomShareModalProps> = ({
  open,
  room,
  onClose,
  onNotify,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedImo, setCopiedImo] = useState(false);
  const [showFriends, setShowFriends] = useState(false);
  const [friendSearch, setFriendSearch] = useState('');
  const [friends, setFriends] = useState<SocialFriendItem[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());

  const roomKey = room.roomNumber || room.id;
  const shareUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/?room=${encodeURIComponent(roomKey)}`;
  }, [roomKey]);

  const shareText = useMemo(
    () => `Join "${room.name}" (Room ID: ${roomKey}) live on ROYAL JUTT!\n${shareUrl}`,
    [room.name, roomKey, shareUrl]
  );

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(`Join "${room.name}" (Room ID: ${roomKey}) on ROYAL JUTT!`)}`;

  useEffect(() => {
    if (!open) {
      setShowFriends(false);
      setCopiedLink(false);
      setCopiedImo(false);
      return;
    }
  }, [open]);

  useEffect(() => {
    if (!open || !showFriends) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoadingFriends(true);
      try {
        const res = await fetchSocialDirectoryApi(friendSearch.trim());
        if (active) setFriends(res.users || []);
      } catch {
        if (active) setFriends([]);
      } finally {
        if (active) setLoadingFriends(false);
      }
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, showFriends, friendSearch]);

  if (!open) return null;

  const copyText = async (value: string, type: 'link' | 'imo') => {
    try {
      await navigator.clipboard.writeText(value);
      if (type === 'link') {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2000);
        onNotify('Room link copied!');
      } else {
        setCopiedImo(true);
        window.setTimeout(() => setCopiedImo(false), 2500);
        onNotify('Invite copied for imo! Open imo and paste to share.');
      }
    } catch {
      onNotify(`Copy this link: ${shareUrl}`);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${room.name} — ROYAL JUTT`,
          text: `Join "${room.name}" (Room ID: ${roomKey}) live on ROYAL JUTT!`,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    await copyText(shareText, 'link');
  };

  const handleInviteFriend = async (friend: SocialFriendItem) => {
    setInvitingId(friend.id);
    try {
      await sendDirectMessageApi(friend.id, {
        messageType: 'text',
        text: `🎤 Room Invite: Join "${room.name}" (ID: ${roomKey}) on ROYAL JUTT!\n${shareUrl}`,
      });
      setInvitedIds((prev) => new Set(prev).add(friend.id));
      onNotify(`Invite sent to ${friend.displayName}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to send invite.');
    } finally {
      setInvitingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-gradient-to-b from-[#231048] via-[#170933] to-[#100624] border border-[#D4AF37]/40 shadow-2xl overflow-hidden text-white max-h-[88dvh] flex flex-col"
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#FDE047]">Share Room</h3>
            <p className="text-[11px] text-[#C4B5FD] truncate">
              {room.name} · ID: <span className="font-mono-num text-white">{roomKey}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share sheet"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {!showFriends ? (
            <>
              {/* Direct link preview */}
              <div className="rounded-2xl bg-[#0D0520] border border-white/10 p-3 flex items-center gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] uppercase tracking-wider text-[#9C92B6]">Direct Room Link</div>
                  <div className="text-xs font-mono-num text-[#E9D5FF] truncate mt-0.5">{shareUrl}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(shareUrl, 'link')}
                  className="min-h-[40px] px-3 rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedLink ? 'Copied' : 'Copy'}
                </button>
              </div>

              {/* Share Channels */}
              <div className="grid grid-cols-3 gap-2.5">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[80px] rounded-2xl bg-[#112C22] border border-emerald-400/35 hover:bg-[#163A2D] flex flex-col items-center justify-center gap-1.5 p-2 text-center transition-colors"
                >
                  <span className="w-9 h-9 rounded-full bg-emerald-500/25 flex items-center justify-center text-emerald-300">
                    <MessageCircle className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-bold text-emerald-100">WhatsApp</span>
                </a>

                <a
                  href={facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[80px] rounded-2xl bg-[#102145] border border-blue-400/35 hover:bg-[#172E5E] flex flex-col items-center justify-center gap-1.5 p-2 text-center transition-colors"
                >
                  <span className="w-9 h-9 rounded-full bg-blue-500/25 flex items-center justify-center text-blue-300">
                    <ExternalLink className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-bold text-blue-100">Facebook</span>
                </a>

                <button
                  type="button"
                  onClick={() => void copyText(shareText, 'imo')}
                  className="min-h-[80px] rounded-2xl bg-[#0F273B] border border-sky-400/35 hover:bg-[#153652] flex flex-col items-center justify-center gap-1.5 p-2 text-center transition-colors"
                >
                  <span className="w-9 h-9 rounded-full bg-sky-500/25 flex items-center justify-center text-sky-300">
                    {copiedImo ? <Check className="w-5 h-5" /> : <Send className="w-5 h-5" />}
                  </span>
                  <span className="text-[11px] font-bold text-sky-100">{copiedImo ? 'Copied!' : 'imo Share'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void copyText(shareUrl, 'link')}
                  className="min-h-[80px] rounded-2xl bg-white/5 border border-white/15 hover:bg-white/10 flex flex-col items-center justify-center gap-1.5 p-2 text-center transition-colors"
                >
                  <span className="w-9 h-9 rounded-full bg-[#D4AF37]/20 flex items-center justify-center text-[#FDE047]">
                    {copiedLink ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
                  </span>
                  <span className="text-[11px] font-bold text-white">Copy Link</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowFriends(true)}
                  className="min-h-[80px] rounded-2xl bg-[#2A144D] border border-purple-400/40 hover:bg-[#361A63] flex flex-col items-center justify-center gap-1.5 p-2 text-center transition-colors"
                >
                  <span className="w-9 h-9 rounded-full bg-purple-500/30 flex items-center justify-center text-purple-200">
                    <UserPlus className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-bold text-purple-100">Friend Invite</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleNativeShare()}
                  className="min-h-[80px] rounded-2xl bg-white/5 border border-white/15 hover:bg-white/10 flex flex-col items-center justify-center gap-1.5 p-2 text-center transition-colors"
                >
                  <span className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center text-white">
                    <Share2 className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-bold text-white">More Options</span>
                </button>
              </div>

              {copiedImo && (
                <div className="rounded-xl bg-sky-500/15 border border-sky-400/35 px-3 py-2 text-xs text-sky-100 flex items-center justify-between gap-2">
                  <span>Invite copied. Paste it inside imo chat!</span>
                  <a
                    href="https://imo.im/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-sky-300 underline shrink-0"
                  >
                    Open imo
                  </a>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowFriends(false)}
                  className="min-h-[40px] px-3 rounded-xl bg-white/10 text-xs font-semibold shrink-0"
                >
                  Back
                </button>
                <input
                  type="text"
                  value={friendSearch}
                  onChange={(e) => setFriendSearch(e.target.value)}
                  placeholder="Search friends or username..."
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0D0520] border border-white/15 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto">
                {loadingFriends ? (
                  <p className="text-xs text-[#C4B5FD] text-center py-6">Loading members...</p>
                ) : friends.length === 0 ? (
                  <div className="text-center py-6 text-xs text-[#C4B5FD] flex flex-col items-center gap-2">
                    <Users className="w-6 h-6 opacity-60" />
                    No members found.
                  </div>
                ) : (
                  friends.map((f) => {
                    const sent = invitedIds.has(f.id);
                    return (
                      <div
                        key={f.id}
                        className="rounded-xl bg-[#0D0520] border border-white/10 px-3 py-2 flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={f.avatarUrl}
                            alt={f.displayName}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover border border-white/20 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{f.displayName}</div>
                            <div className="text-[10px] text-[#9C92B6] truncate">
                              @{f.username}
                              {f.isFollowing && f.isFollower ? ' · Friend' : f.isFollowing ? ' · Following' : ''}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={sent || invitingId === f.id}
                          onClick={() => void handleInviteFriend(f)}
                          className={`min-h-[36px] px-3 rounded-xl text-xs font-bold shrink-0 ${
                            sent
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                              : 'bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D]'
                          } disabled:opacity-70`}
                        >
                          {sent ? 'Invited' : invitingId === f.id ? '...' : 'Invite'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
