import React, { useEffect, useState } from 'react';
import { ArrowDown, Sparkles, X } from 'lucide-react';
import type { RoomContributionEntry } from '../shared/types';
import { fetchRoomContributionsApi } from '../services/api';
import { AvatarWithFrame } from './AvatarWithFrame';

interface RoomContributionSheetProps {
  open: boolean;
  roomId: string;
  onClose: () => void;
  onOpenGiftTray: () => void;
  onSelectUser?: (userId: string) => void;
}

function formatCoinsShort(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2).replace(/\.00$/, '')}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(2).replace(/\.00$/, '')}K`;
  return value.toLocaleString();
}

export const RoomContributionSheet: React.FC<RoomContributionSheetProps> = ({
  open,
  roomId,
  onClose,
  onOpenGiftTray,
  onSelectUser,
}) => {
  const [period, setPeriod] = useState<'day' | 'week' | 'month'>('month');
  const [loading, setLoading] = useState(false);
  const [contributors, setContributors] = useState<RoomContributionEntry[]>([]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    fetchRoomContributionsApi(roomId, period)
      .then((res) => {
        if (!active) return;
        setContributors(res.contributors || []);
      })
      .catch(() => {
        if (!active) return;
        setContributors([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, roomId, period]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full sm:max-w-md max-h-[72dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-gradient-to-b from-[#2A0E6E] via-[#1C084C] to-[#120434] border-t-2 border-x border-[#A855F7]/70 shadow-[0_-8px_40px_rgba(168,85,247,0.45)]"
      >
        {/* Top Overlapping 4-Point Diamond Star Emblem */}
        <div className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 z-10 w-14 h-14 flex items-center justify-center">
          <div className="absolute inset-1 rounded-full bg-fuchsia-500/35 blur-md" />
          <svg viewBox="0 0 64 64" className="relative w-12 h-12 drop-shadow-[0_0_12px_rgba(232,121,249,0.8)]">
            <defs>
              <linearGradient id="rjStarGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#67E8F9" />
                <stop offset="45%" stopColor="#E879F9" />
                <stop offset="100%" stopColor="#FDE047" />
              </linearGradient>
            </defs>
            <path
              d="M32 3 L39 25 L61 32 L39 39 L32 61 L25 39 L3 32 L25 25 Z"
              fill="url(#rjStarGrad)"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
            <circle cx="32" cy="32" r="5" fill="#FFFFFF" opacity="0.9" />
          </svg>
        </div>

        {/* Header */}
        <div className="relative pt-9 pb-3 px-5 flex items-center justify-center shrink-0">
          <h3 className="text-lg font-extrabold tracking-wide bg-gradient-to-r from-[#F5D0FE] via-white to-[#FDE047] bg-clip-text text-transparent">
            Contribution Ranking
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contribution ranking"
            className="absolute right-4 top-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Day | Week | Monthly Segmented Tabs */}
        <div className="px-4 pb-3 shrink-0">
          <div className="grid grid-cols-3 p-1 rounded-full bg-[#3A0E7A]/80 border border-white/15">
            {([
              { id: 'day', label: 'Day' },
              { id: 'week', label: 'Week' },
              { id: 'month', label: 'Monthly' },
            ] as const).map((tab) => {
              const active = period === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPeriod(tab.id)}
                  className={`min-h-[38px] rounded-full text-sm font-bold transition-all ${
                    active
                      ? 'bg-gradient-to-r from-[#D946EF] to-[#EC4899] text-white shadow-[0_0_16px_rgba(232,121,249,0.55)]'
                      : 'text-[#E9D5FF]/80 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Ranked Rows */}
        <div className="flex-1 min-h-[200px] overflow-y-auto px-3.5 pb-5 space-y-2.5">
          {loading ? (
            <div className="py-12 text-center text-sm text-[#D8B4FE]">Loading ranking...</div>
          ) : contributors.length === 0 ? (
            <div className="py-14 flex flex-col items-center justify-center gap-3 text-center">
              <Sparkles className="w-7 h-7 text-[#E879F9]/70" />
              <p className="text-sm font-medium text-[#D8B4FE]/85">No more data</p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGiftTray();
                }}
                className="min-h-[38px] px-5 rounded-full bg-gradient-to-r from-[#D946EF] to-[#9333EA] text-white text-xs font-bold shadow-lg"
              >
                Send First Gift
              </button>
            </div>
          ) : (
            <>
              {contributors.map((entry) => {
                const isTop1 = entry.rank === 1;
                const isTop2 = entry.rank === 2;
                const isTop3 = entry.rank === 3;
                const cardStyle = isTop1
                  ? 'bg-gradient-to-r from-[#4C1D95]/90 via-[#6B21A8]/85 to-[#4C1D95]/90 border-[#FDE047]/80 shadow-[0_0_18px_rgba(253,224,71,0.22)]'
                  : isTop2
                    ? 'bg-gradient-to-r from-[#1E1B4B]/90 via-[#312E81]/85 to-[#3B0764]/90 border-[#67E8F9]/65'
                    : isTop3
                      ? 'bg-gradient-to-r from-[#3B0764]/90 via-[#581C87]/85 to-[#4C1D95]/90 border-[#FB923C]/65'
                      : 'bg-[#1D0B4A]/75 border-white/10';
                const badgeStyle = isTop1
                  ? 'bg-gradient-to-br from-[#FEF08A] to-[#D97706] text-[#1A0836] ring-2 ring-white/60'
                  : isTop2
                    ? 'bg-gradient-to-br from-[#E0F2FE] to-[#38BDF8] text-[#082F49] ring-2 ring-white/50'
                    : isTop3
                      ? 'bg-gradient-to-br from-[#FED7AA] to-[#EA580C] text-[#431407] ring-2 ring-white/50'
                      : 'bg-transparent text-white/85';

                return (
                  <button
                    key={entry.userId}
                    type="button"
                    onClick={() => onSelectUser?.(entry.userId)}
                    className={`w-full px-3 py-2.5 rounded-2xl border flex items-center justify-between gap-2.5 text-left transition-transform active:scale-[0.99] ${cardStyle}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-extrabold shrink-0 tabular-nums ${badgeStyle}`}
                      >
                        {entry.rank}
                      </span>
                      <AvatarWithFrame
                        avatarUrl={entry.avatarUrl}
                        displayName={entry.displayName}
                        size="sm"
                        showBadgeCrest={false}
                      />
                      <span className="text-sm font-bold text-white truncate">
                        {entry.displayName}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 font-mono-num text-sm font-extrabold text-[#FDE047]">
                      <span>{formatCoinsShort(entry.totalCoins)}</span>
                      <ArrowDown className="w-3.5 h-3.5 text-[#E879F9]" />
                    </div>
                  </button>
                );
              })}
              <p className="text-center text-xs text-[#C4B5FD]/60 pt-2">No more data</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
