import React, { useState } from 'react';
import { X, Lock, Globe } from 'lucide-react';
import { createRoom } from '../services/api';
import { DECORATION_CATALOG, isDecorationUnlockedForUser } from '../shared/decorations';
import type { RoomCategory, RoomSummary, RoomThemeId, UserProfile } from '../shared/types';
import { RoomThemeBackdrop } from './RoomThemeBackdrop';

interface CreateRoomModalProps {
  user?: UserProfile | null;
  onClose: () => void;
  onCreated: (room: RoomSummary) => void;
}

const CATEGORIES: RoomCategory[] = ['Voice & Music', 'Gaming', 'VIP Lounge'];
const SEAT_OPTIONS = [4, 6, 8, 12, 20, 30];

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({ user, onClose, onCreated }) => {
  const [name, setName] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [topic, setTopic] = useState('');
  const [category, setCategory] = useState<RoomCategory>('Voice & Music');
  const [maxSeats, setMaxSeats] = useState(30);
  const [themeId, setThemeId] = useState<RoomThemeId>(user?.decorations?.roomTheme || 'velvet_magenta');
  const [isPrivate, setIsPrivate] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const room = await createRoom({
        name,
        roomNumber: roomNumber.trim() || undefined,
        topic: topic || 'Live voice chat, music & games',
        category,
        maxSeats,
        isPrivate,
        passcode: isPrivate ? passcode : undefined,
        themeId,
      });
      onCreated(room);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create room');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92dvh] sm:max-h-[88dvh] flex flex-col overflow-hidden bg-[#120F1D] border border-[#D4AF37]/25 rounded-t-3xl sm:rounded-2xl shadow-2xl"
      >
        <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-[#120F1D]">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#F3CF65]">Host a Voice Room</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create room modal"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#B6ACC8] hover:text-white hover:bg-white/5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-3.5">
            {error && (
              <div className="px-4 py-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-sm">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Room Name</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={48}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Midnight Gold Lounge"
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 text-sm text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Room ID (Letters/Numbers)</label>
                <input
                  type="text"
                  maxLength={24}
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24))}
                  placeholder="e.g. Jutt01 or 10251974"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 text-sm font-mono-num text-[#F3CF65] placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Topic or Vibe</label>
              <input
                type="text"
                maxLength={120}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Chill beats, Ludo matches & open mic"
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 text-sm text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Category</label>
              <div className="grid grid-cols-3 gap-2">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[44px] px-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                      category === cat
                        ? 'bg-[#7C3AED] border-[#9333EA] text-white'
                        : 'bg-[#09080D] border-white/10 text-[#B6ACC8] hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Mic Seats (up to 30)</label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {SEAT_OPTIONS.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setMaxSeats(num)}
                      className={`min-h-[44px] rounded-xl text-sm font-mono-num font-semibold border transition-colors ${
                        maxSeats === num
                          ? 'bg-[#D4AF37] border-[#F3CF65] text-[#09080D]'
                          : 'bg-[#09080D] border-white/10 text-[#B6ACC8]'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Privacy</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsPrivate(false)}
                    className={`min-h-[44px] rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 ${
                      !isPrivate
                        ? 'bg-[#7C3AED] border-[#9333EA] text-white'
                        : 'bg-[#09080D] border-white/10 text-[#B6ACC8]'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Public
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPrivate(true)}
                    className={`min-h-[44px] rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 ${
                      isPrivate
                        ? 'bg-[#D4AF37] border-[#F3CF65] text-[#09080D]'
                        : 'bg-[#09080D] border-white/10 text-[#B6ACC8]'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Private
                  </button>
                </div>
              </div>
            </div>

            {isPrivate && (
              <div>
                <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Room Passcode</label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="4+ characters"
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#09080D] border border-[#D4AF37]/40 text-sm text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">
                Room Stage Theme &amp; Animated Velvet
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {DECORATION_CATALOG.filter((d) => d.category === 'room_bg').map((theme) => {
                  const unlocked = user
                    ? isDecorationUnlockedForUser(theme, user.unlockedDecorations || [], user.vipTier, user.role)
                    : theme.cost === 0;
                  const active = themeId === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => setThemeId(theme.id as RoomThemeId)}
                      className={`relative min-h-[58px] p-2 rounded-xl text-left border overflow-hidden flex flex-col justify-end disabled:opacity-45 ${
                        active
                          ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]/60 text-white'
                          : 'border-white/10 text-[#E9D5FF] hover:border-white/25'
                      }`}
                    >
                      <RoomThemeBackdrop themeId={theme.id} preview />
                      <div className="relative z-10 bg-gradient-to-t from-black/80 via-black/35 to-transparent -m-2 p-2">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold truncate">{theme.name}</span>
                          {!unlocked && <Lock className="w-3 h-3 shrink-0 text-amber-300" />}
                        </div>
                        <div className="text-[10px] text-[#E9D5FF]/85 truncate">
                          {theme.isAnimated ? 'Animated Velvet' : 'Classic'}
                          {theme.vipIncluded ? ` · ${theme.vipIncluded.toUpperCase()}` : ''}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="shrink-0 px-5 py-3.5 pb-safe border-t border-white/10 bg-[#120F1D]/95 backdrop-blur-sm">
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] font-bold text-sm transition-colors disabled:opacity-50"
            >
              {loading ? 'Opening Room...' : 'Launch Room'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
