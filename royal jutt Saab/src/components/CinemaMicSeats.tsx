import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Coins, Home, Lock, Mic, MicOff } from 'lucide-react';
import type { RoomMember, GiftItem } from '../shared/types';
import { AvatarWithFrame } from './AvatarWithFrame';
import { getGiftFallbackThumbnail } from '../shared/r2Media';

export interface CinemaSeatGiftBurst {
  seq: number;
  gift: GiftItem;
  combo: number;
  totalCost?: number;
}

interface CinemaMicSeatsProps {
  seats: Array<RoomMember | null>;
  currentUserId: string;
  stageLocked: boolean;
  lockedSeats: number[];
  micLevel: number;
  remoteSpeakingMap: Record<string, boolean>;
  seatReceivedCoins: Record<string, number>;
  seatSentCoins: Record<string, number>;
  seatGiftBursts: Record<string, CinemaSeatGiftBurst>;
  seatVideoCoinFlashes?: Record<string, { seq: number; amount: number }>;
  showGiftEffects: boolean;
  canControlRoom: boolean;
  onEmptySeatClick: (seatIndex: number, isLocked: boolean) => void;
  onOccupiedSeatClick: (seatIndex: number, member: RoomMember) => void;
}

/** Plush crimson velvet cinema armchair silhouette matching the theater stage screenshot. */
const VelvetArmchairSvg: React.FC<{ occupied?: boolean; compact?: boolean }> = ({
  occupied = false,
  compact = false,
}) => (
  <svg
    viewBox="0 0 84 78"
    className={`pointer-events-none select-none w-full h-full ${occupied ? 'opacity-95' : 'opacity-100'}`}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="velvetBack" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#D93B43" />
        <stop offset="28%" stopColor="#9E1A22" />
        <stop offset="100%" stopColor="#4F090E" />
      </linearGradient>
      <linearGradient id="velvetArm" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#BC2932" />
        <stop offset="65%" stopColor="#751118" />
        <stop offset="100%" stopColor="#3B0508" />
      </linearGradient>
      <linearGradient id="velvetCushion" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#B82A33" />
        <stop offset="55%" stopColor="#7E1219" />
        <stop offset="100%" stopColor="#41060A" />
      </linearGradient>
    </defs>

    {/* Ground shadow */}
    <ellipse cx="42" cy="72" rx="34" ry="5" fill="#000000" opacity="0.45" />

    {/* Tall curved backrest */}
    <rect
      x="12"
      y={compact ? 4 : 3}
      width="60"
      height={compact ? 54 : 55}
      rx="16"
      fill="url(#velvetBack)"
      stroke="#E55860"
      strokeOpacity="0.42"
      strokeWidth="1.2"
    />

    {/* Subtle top velvet sheen */}
    <path
      d="M22 7 Q42 2 62 7"
      fill="none"
      stroke="#FF9CA1"
      strokeOpacity="0.45"
      strokeWidth="1.5"
      strokeLinecap="round"
    />

    {/* Left padded armrest */}
    <rect
      x="4"
      y="34"
      width="12"
      height="31"
      rx="5.5"
      fill="url(#velvetArm)"
      stroke="#C83E46"
      strokeOpacity="0.35"
      strokeWidth="1"
    />

    {/* Right padded armrest */}
    <rect
      x="68"
      y="34"
      width="12"
      height="31"
      rx="5.5"
      fill="url(#velvetArm)"
      stroke="#C83E46"
      strokeOpacity="0.35"
      strokeWidth="1"
    />

    {/* Bottom seat cushion */}
    <rect
      x="10"
      y="54"
      width="64"
      height="15"
      rx="6"
      fill="url(#velvetCushion)"
      stroke="#DC4E56"
      strokeOpacity="0.35"
      strokeWidth="1"
    />
    {/* Cushion highlight */}
    <line
      x1="18"
      y1="57"
      x2="66"
      y2="57"
      stroke="#FF9CA1"
      strokeOpacity="0.28"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
  </svg>
);

export const CinemaMicSeats: React.FC<CinemaMicSeatsProps> = ({
  seats,
  currentUserId,
  stageLocked,
  lockedSeats,
  micLevel,
  remoteSpeakingMap,
  seatReceivedCoins,
  seatSentCoins,
  seatGiftBursts,
  seatVideoCoinFlashes,
  showGiftEffects,
  canControlRoom,
  onEmptySeatClick,
  onOccupiedSeatClick,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const totalSeats = seats.length;
  // Exact screenshot arrangement: 4 top + 5 bottom for 9 seats; 4+4 for 8 seats; 6-col grid for >9
  const useStaggeredTheater = totalSeats <= 9;
  const topRowCount = totalSeats === 9 ? 4 : totalSeats === 8 ? 4 : Math.min(4, totalSeats);
  const topRow = seats.slice(0, topRowCount).map((member, i) => ({ member, idx: i }));
  const bottomRow = seats.slice(topRowCount).map((member, i) => ({ member, idx: i + topRowCount }));

  const renderChair = (seatMember: RoomMember | null, idx: number, compact = false) => {
    const isSeatLocked = stageLocked || lockedSeats.includes(idx);
    const isHostSlot = Boolean(seatMember?.isHost || (useStaggeredTheater && idx === 0));
    const displayNum = useStaggeredTheater && totalSeats === 9 ? idx : idx + 1;
    const chairSize = compact
      ? 'w-[46px] h-[42px] sm:w-[58px] sm:h-[54px]'
      : isHostSlot && seatMember
        ? 'w-[56px] h-[50px] sm:w-[70px] sm:h-[64px]'
        : 'w-[52px] h-[46px] sm:w-[66px] sm:h-[60px]';

    if (!seatMember) {
      return (
        <div key={idx} className="flex flex-col items-center shrink-0">
          <button
            type="button"
            onClick={() => onEmptySeatClick(idx, isSeatLocked)}
            aria-label={isSeatLocked ? `Seat ${displayNum} locked` : `Take mic seat ${displayNum}`}
            className={`relative ${chairSize} flex items-center justify-center transition-transform active:scale-95 group`}
          >
            <VelvetArmchairSvg compact={compact} />
            <span
              className={`absolute ${
                compact ? 'top-[7px] w-6 h-6' : 'top-[8px] w-7 h-7 sm:w-9 sm:h-9'
              } rounded-full bg-[#3A0C10]/85 border border-white/25 group-hover:border-[#FDE047]/80 flex items-center justify-center shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)] transition-colors`}
            >
              {isSeatLocked ? (
                <Lock className={`${compact ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5'} text-amber-300`} />
              ) : (
                <Mic className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5 sm:w-4 sm:h-4'} text-white/90`} />
              )}
            </span>
          </button>
          <span className="mt-0.5 text-[10px] font-semibold text-white/85 leading-none tabular-nums">
            {useStaggeredTheater && totalSeats === 9 && idx === 0 ? 'Host' : displayNum}
          </span>
          {canControlRoom && isSeatLocked && (
            <span className="text-[8px] text-amber-300/90 leading-none mt-0.5">Locked</span>
          )}
        </div>
      );
    }

    const isMe = seatMember.userId === currentUserId;
    const speaking =
      (isMe && micLevel > 15 && !seatMember.isMuted) ||
      seatMember.isSpeaking ||
      remoteSpeakingMap[seatMember.userId];
    const seatCoinsValue = seatReceivedCoins[seatMember.userId] || 0;
    const seatGiftBurst = seatGiftBursts[seatMember.userId];
    const seatVideoFlash = seatVideoCoinFlashes?.[seatMember.userId];
    const isSmallPictureGift = Boolean(
      seatGiftBurst &&
        ((seatGiftBurst.gift.thumbnailUrl && seatGiftBurst.gift.thumbnailUrl.trim() !== '') ||
          (seatGiftBurst.gift.videoUrl && seatGiftBurst.gift.mediaType === 'image'))
    );
    const formatCompactCoins = (val: number) => {
      const n = Math.max(0, Math.floor(val));
      if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
      if (n >= 10_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
      return n.toLocaleString();
    };

    return (
      <div key={seatMember.userId} className="relative flex flex-col items-center shrink-0">
        {showGiftEffects && seatGiftBurst && (
          <div
            key={seatGiftBurst.seq}
            className="pointer-events-none absolute -top-8 left-1/2 z-40 flex flex-col items-center animate-seat-gift"
            aria-hidden="true"
          >
            {typeof seatGiftBurst.totalCost === 'number' && seatGiftBurst.totalCost > 0 && (
              <span className="mb-0.5 px-1.5 py-[1px] rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FDE047] text-[#1A082E] text-[8px] font-black font-mono-num leading-none shadow-[0_2px_6px_rgba(253,224,71,0.7)] whitespace-nowrap">
                +{formatCompactCoins(seatGiftBurst.totalCost)}
              </span>
            )}
            <div className="relative w-8 h-8 rounded-full bg-gradient-to-br from-[#F3CF65]/35 to-[#EC4899]/35 border border-[#F3CF65] flex items-center justify-center shadow-lg">
              {isSmallPictureGift ? (
                <img
                  src={
                    seatGiftBurst.gift.thumbnailUrl ||
                    (seatGiftBurst.gift.mediaType === 'image' ? seatGiftBurst.gift.videoUrl : undefined) ||
                    undefined
                  }
                  alt=""
                  onError={(e) => {
                    const target = e.currentTarget;
                    const fallback = getGiftFallbackThumbnail(seatGiftBurst.gift);
                    if (target.src !== fallback && !target.dataset.tried) {
                      target.dataset.tried = 'true';
                      target.src = fallback;
                    } else {
                      target.style.display = 'none';
                    }
                  }}
                  className="w-6 h-6 rounded-full object-cover"
                />
              ) : (
                <span className="text-base leading-none">{seatGiftBurst.gift.emoji}</span>
              )}
              {seatGiftBurst.combo > 1 && (
                <span className="absolute -top-1 -right-2 px-1 rounded-full bg-rose-500 text-[8px] font-black text-white leading-tight">
                  ×{seatGiftBurst.combo}
                </span>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => onOccupiedSeatClick(idx, seatMember)}
          className={`relative ${chairSize} flex items-center justify-center transition-transform hover:scale-105 active:scale-95`}
        >
          <VelvetArmchairSvg occupied compact={compact} />

          {/* Concentric speaking / host halo rings like screenshot */}
          {(isHostSlot || speaking) && (
            <>
              <span
                className={`pointer-events-none absolute ${
                  compact ? 'top-[2px] w-9 h-9' : 'top-[2px] w-10 h-10 sm:w-13 sm:h-13'
                } rounded-full border ${
                  speaking
                    ? 'border-emerald-400/75 animate-ping'
                    : 'border-emerald-400/35'
                }`}
              />
              <span
                className={`pointer-events-none absolute ${
                  compact ? 'top-[4px] w-8 h-8' : 'top-[4px] w-9 h-9 sm:w-12 sm:h-12'
                } rounded-full border border-[#A855F7]/75 shadow-[0_0_12px_rgba(52,211,153,0.45)]`}
              />
            </>
          )}

          <div
            className={`absolute ${
              compact ? 'top-[4px]' : 'top-[5px] sm:top-[7px]'
            } flex items-center justify-center`}
          >
            <AvatarWithFrame
              avatarUrl={seatMember.avatarUrl}
              displayName={seatMember.displayName}
              frameId={seatMember.decorations?.frame}
              frameMeta={seatMember.activeFrameMeta}
              micWaveId={seatMember.decorations?.micWave}
              speaking={Boolean(speaking)}
              size="xs"
              showBadgeCrest={false}
            />
          </div>

          <span
            className={`absolute ${
              compact ? 'bottom-[10px] right-[5px] w-3.5 h-3.5' : 'bottom-[10px] right-[7px] w-3.5 h-3.5 sm:w-4 sm:h-4'
            } z-30 rounded-full flex items-center justify-center border border-[#2B0608] ${
              seatMember.isMuted ? 'bg-rose-600 text-white' : 'bg-emerald-400 text-[#09080D]'
            }`}
          >
            {seatMember.isMuted ? <MicOff className="w-2 h-2 sm:w-2.5 sm:h-2.5" /> : <Mic className="w-2 h-2 sm:w-2.5 sm:h-2.5" />}
          </span>
        </button>

        <div className="mt-0.5 flex items-center justify-center gap-0.5 max-w-[70px]">
          {isHostSlot && (
            <span className="w-3 h-3 rounded bg-emerald-500/90 text-[#041D14] flex items-center justify-center shrink-0">
              <Home className="w-2 h-2 stroke-[2.8]" />
            </span>
          )}
          <span className="text-[10px] font-semibold text-white truncate leading-tight">
            {seatMember.displayName}
          </span>
        </div>

        {(seatCoinsValue > 0 || seatVideoFlash) && (
          <span
            title={`Received: ${seatCoinsValue.toLocaleString()} | Sent: ${(seatSentCoins[seatMember.userId] || 0).toLocaleString()}`}
            className={`mt-0.5 inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-full text-[8px] font-bold font-mono-num leading-none transition-all ${
              seatVideoFlash
                ? 'bg-gradient-to-r from-[#F59E0B] to-[#D4AF37] border border-white/80 text-[#09080D] shadow-[0_0_12px_rgba(253,224,71,0.85)] scale-105'
                : 'bg-black/50 border border-[#F3CF65]/40 text-[#F3CF65]'
            }`}
          >
            <Coins className="w-2 h-2 shrink-0" />
            <span>
              {formatCompactCoins(seatCoinsValue)}
              {seatVideoFlash ? ` (+${formatCompactCoins(seatVideoFlash.amount)})` : ''}
            </span>
          </span>
        )}
      </div>
    );
  };

  return (
    <div
      className="relative -mx-3 sm:-mx-5 px-2 pt-1.5 pb-0.5 border-b border-white/5"
      style={{
        backgroundImage:
          'repeating-linear-gradient(90deg, rgba(110,12,18,0.18) 0px, rgba(110,12,18,0.18) 12px, rgba(20,2,4,0.22) 12px, rgba(20,2,4,0.22) 24px), linear-gradient(180deg, #520D11 0%, #310608 62%, #1D0305 100%)',
      }}
    >
      {!collapsed && (
        useStaggeredTheater ? (
          <div className="space-y-0.5 sm:space-y-1">
            {/* Top Row: Host + 1, 2, 3 */}
            <div className="flex items-start justify-center gap-1.5 sm:gap-3">
              {topRow.map(({ member, idx }) => renderChair(member, idx, false))}
            </div>
            {/* Bottom Row: 4, 5, 6, 7, 8 */}
            {bottomRow.length > 0 && (
              <div className="flex items-start justify-center gap-1 sm:gap-2.5">
                {bottomRow.map(({ member, idx }) => renderChair(member, idx, false))}
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-6 gap-x-0.5 gap-y-1 justify-items-center max-h-[155px] overflow-y-auto px-1">
            {seats.map((member, idx) => renderChair(member, idx, true))}
          </div>
        )
      )}

      {/* Centered collapse chevron right below the theater seats */}
      <div className="flex justify-center pt-0">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? 'Expand theater mic seats' : 'Collapse theater mic seats'}
          className="px-4 py-0.5 rounded-full text-white/75 hover:text-white flex items-center gap-1 text-[10px] font-semibold"
        >
          {collapsed ? (
            <>
              <ChevronDown className="w-4 h-4" />
              <span>Show Seats ({seats.filter(Boolean).length}/{totalSeats})</span>
            </>
          ) : (
            <ChevronUp className="w-4 h-4" />
          )}
        </button>
      </div>
    </div>
  );
};
