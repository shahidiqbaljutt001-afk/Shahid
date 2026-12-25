import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Heart,
  ImagePlus,
  MessageCircle,
  Send,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  createMomentApi,
  deleteMomentApi,
  fetchMomentCommentsApi,
  fetchMomentsApi,
  postMomentCommentApi,
  toggleFollowUserApi,
  toggleMomentLikeApi,
  uploadMomentPhotoApi,
} from '../services/api';
import type { MomentComment, MomentItem, UserProfile } from '../shared/types';
import { AvatarWithFrame } from './AvatarWithFrame';

interface MomentsViewProps {
  user: UserProfile | null;
  onRequireAuth: (afterAuth?: () => void) => void;
  onNotify: (msg: string) => void;
}

function formatMomentTime(iso: string): string {
  try {
    const d = new Date(iso);
    const diffMs = Date.now() - d.getTime();
    const min = Math.floor(diffMs / 60000);
    if (min < 1) return 'Just now';
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export const MomentsView: React.FC<MomentsViewProps> = ({ user, onRequireAuth, onNotify }) => {
  const [tab, setTab] = useState<'latest' | 'hot' | 'following'>('latest');
  const [moments, setMoments] = useState<MomentItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [composerOpen, setComposerOpen] = useState(false);
  const [caption, setCaption] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [posting, setPosting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [activeCommentsId, setActiveCommentsId] = useState<string | null>(null);
  const [comments, setComments] = useState<MomentComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);

  const loadMoments = useCallback(async (targetTab: 'latest' | 'hot' | 'following') => {
    setLoading(true);
    try {
      const res = await fetchMomentsApi(targetTab);
      setMoments(res.moments);
    } catch {
      // ignore transient errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMoments(tab);
  }, [tab, loadMoments]);

  const handleToggleLike = async (moment: MomentItem) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      const res = await toggleMomentLikeApi(moment.id);
      setMoments((prev) =>
        prev.map((m) => (m.id === moment.id ? { ...m, likedByMe: res.liked, likesCount: res.likesCount } : m))
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to like moment.');
    }
  };

  const handleToggleFollow = async (targetUserId: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      const res = await toggleFollowUserApi(targetUserId);
      setMoments((prev) =>
        prev.map((m) => (m.userId === targetUserId ? { ...m, isFollowing: res.following } : m))
      );
      onNotify(res.following ? 'Following member.' : 'Unfollowed member.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update follow status.');
    }
  };

  const handleOpenComments = async (momentId: string) => {
    if (activeCommentsId === momentId) {
      setActiveCommentsId(null);
      return;
    }
    setActiveCommentsId(momentId);
    setLoadingComments(true);
    setComments([]);
    try {
      const res = await fetchMomentCommentsApi(momentId);
      setComments(res.comments);
    } catch {
      // ignore
    } finally {
      setLoadingComments(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent, momentId: string) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const text = commentText.trim();
    if (!text) return;
    try {
      const res = await postMomentCommentApi(momentId, text);
      setComments((prev) => [...prev, res.comment]);
      setCommentText('');
      setMoments((prev) =>
        prev.map((m) => (m.id === momentId ? { ...m, commentsCount: res.commentsCount } : m))
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to post comment.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploading(true);
    try {
      const res = await uploadMomentPhotoApi(file);
      setImageUrl(res.imageUrl);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateMoment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caption.trim() && !imageUrl) {
      onNotify('Add text or a photo first.');
      return;
    }
    setPosting(true);
    try {
      const res = await createMomentApi({ caption: caption.trim(), imageUrl });
      setMoments((prev) => [res.moment, ...prev]);
      setCaption('');
      setImageUrl(null);
      setComposerOpen(false);
      onNotify('Moment shared.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to share moment.');
    } finally {
      setPosting(false);
    }
  };

  const handleDelete = async (momentId: string) => {
    try {
      await deleteMomentApi(momentId);
      setMoments((prev) => prev.filter((m) => m.id !== momentId));
      onNotify('Moment deleted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete moment.');
    }
  };

  return (
    <div className="min-h-[calc(100dvh-4rem)] pb-24 md:pb-10 bg-gradient-to-b from-[#4B1294] via-[#1C0A3B] to-[#0B0516]">
      <div className="max-w-4xl mx-auto px-4 pt-5 space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
              Moment
            </h1>
            <p className="text-xs sm:text-sm text-[#D9C6F8]/85 mt-0.5">
              Share your life, connect the world.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!user) {
                onRequireAuth(() => setComposerOpen(true));
                return;
              }
              setComposerOpen(true);
            }}
            className="hidden sm:inline-flex min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] hover:brightness-110 text-white text-xs font-bold items-center gap-2 whitespace-nowrap shrink-0 shadow-lg"
          >
            <Send className="w-4 h-4" />
            Post Moment
          </button>
        </div>

        {/* Segmented Filter Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#16082E]/85 border border-white/15">
          {([
            { id: 'latest', label: 'Latest' },
            { id: 'hot', label: 'Hot' },
            { id: 'following', label: 'Following' },
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all ${
                tab === item.id
                  ? 'bg-gradient-to-r from-[#7C3AED] to-[#C026D3] text-white shadow-md'
                  : 'text-[#CBB6EB] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Moments Feed */}
        {loading ? (
          <div className="py-16 text-center text-sm text-[#CBB6EB]">Loading moments...</div>
        ) : moments.length === 0 ? (
          <div className="rounded-3xl bg-[#190A33]/80 border border-white/10 p-10 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-[#7C3AED]/40 to-[#EC4899]/30 flex items-center justify-center">
              <ImagePlus className="w-8 h-8 text-[#F3CF65]" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-white">No moments yet</h2>
              <p className="text-xs text-[#CBB6EB]/85 max-w-xs mx-auto">
                {tab === 'following'
                  ? 'Follow members to see their latest posts and photos here.'
                  : 'Be the first to share a photo or update with the community.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  onRequireAuth(() => setComposerOpen(true));
                  return;
                }
                setComposerOpen(true);
              }}
              className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#EC4899] text-white text-xs font-bold inline-flex items-center gap-2"
            >
              <Send className="w-4 h-4" />
              Share Your First Moment
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {moments.map((m) => (
              <article
                key={m.id}
                className="rounded-2xl bg-[#1A0B36]/90 border border-[#A855F7]/25 p-4 space-y-3 shadow-lg"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarWithFrame
                      avatarUrl={m.avatarUrl}
                      displayName={m.displayName}
                      frameMeta={m.activeFrameMeta}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white truncate">{m.displayName}</span>
                        {m.vipTier !== 'none' && (
                          <span className="text-[11px] font-bold text-[#F3CF65]">
                            {m.vipTier.toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#BFA8E2] tabular-nums">
                        @{m.username} · {formatMomentTime(m.createdAt)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {user?.id !== m.userId && (
                      <button
                        type="button"
                        onClick={() => handleToggleFollow(m.userId)}
                        className={`min-h-[36px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                          m.isFollowing
                            ? 'bg-white/10 text-[#E9D5FF]'
                            : 'bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-white'
                        }`}
                      >
                        {m.isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                        {m.isFollowing ? 'Following' : 'Follow'}
                      </button>
                    )}
                    {(user?.id === m.userId || user?.role === 'super_admin') && (
                      <button
                        type="button"
                        onClick={() => handleDelete(m.id)}
                        aria-label="Delete moment"
                        className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-[#BFA8E2] hover:text-rose-300 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {m.caption && (
                  <p className="text-sm text-[#F3ECFF] leading-relaxed whitespace-pre-wrap break-words">
                    {m.caption}
                  </p>
                )}

                {m.imageUrl && (
                  <div className="rounded-xl overflow-hidden bg-[#0E0520] max-h-96 flex items-center justify-center">
                    <img
                      src={m.imageUrl}
                      alt={m.caption || 'Shared moment photo'}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-96 object-cover"
                    />
                  </div>
                )}

                <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-4 text-xs text-[#CBB6EB]">
                  <span className="tabular-nums">{formatMomentTime(m.createdAt)}</span>
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => handleOpenComments(m.id)}
                      className="min-h-[36px] px-2 inline-flex items-center gap-1.5 hover:text-white tabular-nums"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>{m.commentsCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleLike(m)}
                      className={`min-h-[36px] px-2 inline-flex items-center gap-1.5 tabular-nums transition-colors ${
                        m.likedByMe ? 'text-[#FB7185]' : 'hover:text-white'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${m.likedByMe ? 'fill-current' : ''}`} />
                      <span>{m.likesCount}</span>
                    </button>
                  </div>
                </div>

                {activeCommentsId === m.id && (
                  <div className="pt-3 border-t border-white/10 space-y-2.5">
                    {loadingComments ? (
                      <div className="text-xs text-[#BFA8E2]">Loading comments...</div>
                    ) : comments.length === 0 ? (
                      <div className="text-xs text-[#BFA8E2]">No comments yet. Say hello!</div>
                    ) : (
                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {comments.map((c) => (
                          <div key={c.id} className="flex items-start gap-2.5 text-xs">
                            <img
                              src={c.avatarUrl}
                              alt={c.displayName}
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-full object-cover shrink-0"
                            />
                            <div className="min-w-0 flex-1 bg-[#100624] rounded-xl px-3 py-2">
                              <div className="font-bold text-[#F3CF65]">{c.displayName}</div>
                              <div className="text-[#EFE7FF] break-words">{c.text}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <form onSubmit={(e) => handlePostComment(e, m.id)} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder="Write a comment..."
                        maxLength={300}
                        className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0D051D] border border-white/15 text-xs text-white placeholder-[#8D78B3] focus:outline-none focus:border-[#D4AF37]"
                      />
                      <button
                        type="submit"
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold whitespace-nowrap"
                      >
                        Send
                      </button>
                    </form>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Floating Mobile Post Moment Button */}
      <button
        type="button"
        onClick={() => {
          if (!user) {
            onRequireAuth(() => setComposerOpen(true));
            return;
          }
          setComposerOpen(true);
        }}
        aria-label="Share a new moment"
        className="sm:hidden fixed right-4 bottom-20 z-30 w-14 h-14 rounded-full bg-gradient-to-br from-[#A855F7] via-[#C026D3] to-[#EC4899] border-2 border-[#F3CF65]/70 shadow-2xl flex items-center justify-center text-white active:scale-95 transition-transform"
      >
        <Send className="w-6 h-6" />
      </button>

      {/* Post Moment Modal */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setComposerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[90dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl bg-[#180A33] border border-[#A855F7]/40 shadow-2xl"
          >
            <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <h2 className="font-display text-lg font-bold text-[#F3CF65]">Share Moment</h2>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-[#CBB6EB] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateMoment} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
                <textarea
                  rows={4}
                  maxLength={600}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Share something with ROYAL JUTT..."
                  className="w-full p-3.5 rounded-xl bg-[#0D041E] border border-white/15 text-sm text-white placeholder-[#8D78B3] focus:outline-none focus:border-[#D4AF37] resize-none"
                />
                {imageUrl && (
                  <div className="relative rounded-xl overflow-hidden bg-black/40">
                    <img src={imageUrl} alt="Preview" className="w-full max-h-56 object-cover" />
                    <button
                      type="button"
                      onClick={() => setImageUrl(null)}
                      className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/70 text-white flex items-center justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  className="w-full min-h-[44px] rounded-xl bg-[#27114F] hover:bg-[#34186B] border border-[#A855F7]/30 text-xs font-bold text-[#E9D5FF] inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <ImagePlus className="w-4 h-4 text-[#F3CF65]" />
                  {uploading ? 'Uploading Photo...' : 'Add Photo from Gallery'}
                </button>
              </div>
              <div className="shrink-0 px-5 py-3.5 pb-safe border-t border-white/10">
                <button
                  type="submit"
                  disabled={posting || uploading}
                  className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#9333EA] to-[#EC4899] text-white font-bold text-sm disabled:opacity-50"
                >
                  {posting ? 'Sharing...' : 'Publish Moment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
