import React, { useEffect, useRef, useState } from 'react';
import { Coins, Flame, X } from 'lucide-react';
import type { GiftItem } from '../shared/types';
import { getHighestComboMilestone } from '../shared/levels';
import { getGiftFallbackThumbnail } from '../shared/r2Media';

export interface ActiveComboSession {
  gift: GiftItem;
  receiverId: string;
  receiverName: string;
  quantity: number;
  count: number;
  expiresAt: number;
  windowMs: number;
  seq: number;
  milestoneHit: number | null;
}

interface GiftComboOverlayProps {
  session: ActiveComboSession | null;
  availableCoins: number;
  milestones?: number[];
  onComboTap: () => void;
  onDismiss: () => void;
}

function getMilestoneStyle(count: number, milestones: number[]) {
  const tier = getHighestComboMilestone(count, milestones) ?? 0;
  if (tier >= 50) {
    return {
      ring: '#FDE047',
      btn: 'from-[#F59E0B] via-[#EC4899] to-[#8B5CF6]',
      glow: 'shadow-[0_0_32px_rgba(253,224,71,0.85)]',
      label: 'LEGENDARY',
    };
  }
  if (tier >= 20) {
    return {
      ring: '#22D3EE',
      btn: 'from-[#06B6D4] via-[#8B5CF6] to-[#EC4899]',
      glow: 'shadow-[0_0_28px_rgba(34,211,238,0.8)]',
      label: 'SUPER',
    };
  }
  if (tier >= 10) {
    return {
      ring: '#F472B6',
      btn: 'from-[#EC4899] via-[#F43F5E] to-[#F59E0B]',
      glow: 'shadow-[0_0_24px_rgba(236,72,153,0.75)]',
      label: 'MEGA',
    };
  }
  if (tier >= 5) {
    return {
      ring: '#FB923C',
      btn: 'from-[#F97316] via-[#EC4899] to-[#D4AF37]',
      glow: 'shadow-[0_0_22px_rgba(249,115,22,0.7)]',
      label: 'HOT',
    };
  }
  return {
    ring: '#F3CF65',
    btn: 'from-[#D4AF37] via-[#F59E0B] to-[#EC4899]',
    glow: 'shadow-[0_0_20px_rgba(243,207,101,0.6)]',
    label: 'COMBO',
  };
}

export const GiftComboOverlay: React.FC<GiftComboOverlayProps> = ({
  session,
  availableCoins,
  milestones = [2, 5, 10, 20, 50],
  onComboTap,
  onDismiss,
}) => {
  const [remainingPct, setRemainingPct] = useState(100);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;

  useEffect(() => {
    if (!session) return;
    const tick = () => {
      const left = Math.max(0, session.expiresAt - Date.now());
      const pct = Math.max(0, Math.min(100, (left / Math.max(1000, session.windowMs)) * 100));
      setRemainingPct(pct);
      setSecondsLeft(Math.ceil(left / 1000));
      if (left <= 0) {
        dismissRef.current();
      }
    };
    tick();
    const id = window.setInterval(tick, 60);
    return () => window.clearInterval(id);
  }, [session?.seq, session?.expiresAt, session?.windowMs]);

  if (!session) return null;

  const tapCost = session.gift.cost * session.quantity;
  const canAfford = availableCoins >= tapCost;
  const style = getMilestoneStyle(session.count, milestones);
  const radius = 37;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - remainingPct / 100);

  return (
    <div className="fixed right-3 bottom-24 sm:right-6 sm:bottom-24 z-50 flex flex-col items-end gap-2 select-none pointer-events-none">
      {/* Live Milestone Celebration Callout (x2, x5, x10, x20, x50) */}
      {session.milestoneHit && (
        <div
          key={`milestone-${session.seq}`}
          className="px-3 py-1 rounded-full bg-gradient-to-r from-[#F59E0B] via-[#EC4899] to-[#7C3AED] border border-[#FDE68A] text-white text-xs font-black tracking-wider uppercase shadow-2xl animate-gift-combo inline-flex items-center gap-1"
        >
          <Flame className="w-3.5 h-3.5 text-[#FDE047]" />
          <span>
            {style.label} ×{session.milestoneHit}!
          </span>
        </div>
      )}

      {/* Main External Floating Combo Button */}
      <div className="relative pointer-events-auto flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss combo button"
          className="absolute -top-2 -left-2 z-20 w-6 h-6 rounded-full bg-black/80 border border-white/25 text-white/80 hover:text-white flex items-center justify-center"
        >
          <X className="w-3 h-3" />
        </button>

        {/* Live Combo Count Pill */}
        <div
          key={`count-${session.seq}`}
          className="px-2.5 py-0.5 rounded-full bg-black/85 border border-[#F3CF65]/80 text-[#FDE047] font-mono-num text-sm font-black italic shadow-lg animate-gift-combo"
        >
          ×{session.count}
        </div>

        {/* Circular SVG Countdown + Tactile Tap Button */}
        <div className="relative w-20 h-20 flex items-center justify-center">
          <svg
            className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
            viewBox="0 0 84 84"
          >
            <circle
              cx="42"
              cy="42"
              r={radius}
              fill="rgba(18, 8, 36, 0.85)"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="4.5"
            />
            <circle
              cx="42"
              cy="42"
              r={radius}
              fill="none"
              stroke={style.ring}
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
          </svg>

          <button
            type="button"
            disabled={!canAfford}
            onClick={onComboTap}
            aria-label={`Send ${session.gift.name} combo again`}
            className={`relative z-10 w-[66px] h-[66px] rounded-full bg-gradient-to-br ${style.btn} ${style.glow} border-2 border-[#FEF08A]/90 flex flex-col items-center justify-center text-white active:scale-90 hover:scale-105 transition-transform disabled:opacity-45 disabled:grayscale`}
          >
            <span className="text-base leading-none drop-shadow">
              {session.gift.mediaType === 'image' && session.gift.thumbnailUrl ? (
                <img
                  src={session.gift.thumbnailUrl}
                  alt=""
                  onError={(e) => {
                    const target = e.currentTarget;
                    const fallback = getGiftFallbackThumbnail(session.gift);
                    if (target.src !== fallback && !target.dataset.tried) {
                      target.dataset.tried = 'true';
                      target.src = fallback;
                    } else {
                      target.style.display = 'none';
                    }
                  }}
                  className="w-6 h-6 rounded-full object-cover mx-auto"
                />
              ) : (
                session.gift.emoji
              )}
            </span>
            <span className="text-[10px] font-black tracking-wide leading-tight mt-0.5 drop-shadow">
              COMBO
            </span>
            <span className="text-[8px] font-mono-num font-bold opacity-95 leading-none">
              {secondsLeft}s
            </span>
          </button>
        </div>

        {/* Exact Cost & Recipient Tag */}
        <div className="max-w-[140px] px-2.5 py-1 rounded-xl bg-[#120824]/95 border border-[#D4AF37]/45 text-center shadow-xl">
          <div className="text-[10px] font-bold text-white truncate">
            {session.gift.name}
            {session.quantity > 1 ? ` ×${session.quantity}` : ''}
          </div>
          <div className="text-[9px] text-[#F3CF65] font-mono-num font-bold inline-flex items-center justify-center gap-0.5">
            <Coins className="w-2.5 h-2.5" />
            <span>{tapCost.toLocaleString()}</span>
            {!canAfford && <span className="text-rose-400 ml-1">Low</span>}
          </div>
        </div>
      </div>
    </div>
  );
};
