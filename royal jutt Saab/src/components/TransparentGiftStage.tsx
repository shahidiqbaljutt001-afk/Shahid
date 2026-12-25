import React, { useMemo } from 'react';
import type { GiftItem, GiftOverlayStyle } from '../shared/types';
import { getGiftFallbackThumbnail, resolveGiftIconUrl } from '../shared/r2Media';

export interface ActiveTransparentGift {
  seq: number;
  gift: GiftItem;
  senderName: string;
  receiverName: string;
  combo: number;
  totalCost: number;
}

interface TransparentGiftStageProps {
  activeGift: ActiveTransparentGift | null;
  trayOpen: boolean;
}

const ACCENT_GLOW: Record<GiftItem['accent'], string> = {
  rose: 'rgba(244, 114, 182, 0.58)',
  gold: 'rgba(253, 224, 71, 0.55)',
  violet: 'rgba(192, 132, 252, 0.62)',
  cyan: 'rgba(56, 189, 248, 0.55)',
};

function inferOverlayStyle(gift: GiftItem): GiftOverlayStyle {
  if (gift.overlayStyle) return gift.overlayStyle;
  const hay = `${gift.id} ${gift.name}`.toLowerCase();
  if (hay.includes('love_bouquet') || hay.includes('i love you')) return 'bouquet_love';
  if (hay.includes('finger') || hay.includes('hand_heart')) return 'finger_heart';
  if (hay.includes('voice') || hay.includes('mic')) return 'voice_mic';
  if (hay.includes('dome') || hay.includes('bell')) return 'heart_dome';
  if (hay.includes('carousel')) return 'carousel';
  if (hay.includes('rose') || hay.includes('bouquet') || hay.includes('flower') || hay.includes('petal')) {
    return 'rose_rain';
  }
  return 'float_cute';
}

function isCutoutTransparentAsset(url: string): boolean {
  return /\.(png|webp|gif)(?:$|[?#])|^data:image\/(png|webp|gif)/i.test(url);
}

const PETAL_SEEDS = [
  { left: 6, delay: 0.0, dur: 2.9, size: 14, drift: 26, rot: 45, tint: '#fbcfe8' },
  { left: 14, delay: 0.25, dur: 3.2, size: 16, drift: -22, rot: 120, tint: '#fff1f2' },
  { left: 22, delay: 0.5, dur: 2.7, size: 12, drift: 34, rot: 210, tint: '#f9a8d4' },
  { left: 31, delay: 0.1, dur: 3.4, size: 17, drift: -18, rot: 75, tint: '#fda4af' },
  { left: 39, delay: 0.7, dur: 2.8, size: 13, drift: 28, rot: 300, tint: '#ffffff' },
  { left: 48, delay: 0.35, dur: 3.1, size: 15, drift: -30, rot: 160, tint: '#fbcfe8' },
  { left: 56, delay: 0.15, dur: 2.95, size: 16, drift: 22, rot: 35, tint: '#f472b6' },
  { left: 64, delay: 0.6, dur: 3.3, size: 13, drift: -26, rot: 250, tint: '#fff1f2' },
  { left: 72, delay: 0.05, dur: 2.85, size: 17, drift: 18, rot: 95, tint: '#f9a8d4' },
  { left: 80, delay: 0.45, dur: 3.15, size: 14, drift: -24, rot: 190, tint: '#fda4af' },
  { left: 88, delay: 0.2, dur: 2.75, size: 15, drift: 20, rot: 270, tint: '#ffffff' },
  { left: 94, delay: 0.65, dur: 3.0, size: 12, drift: -32, rot: 145, tint: '#fbcfe8' },
  { left: 10, delay: 0.9, dur: 2.9, size: 13, drift: 16, rot: 60, tint: '#f472b6' },
  { left: 27, delay: 1.05, dur: 2.6, size: 15, drift: -20, rot: 200, tint: '#fff1f2' },
  { left: 44, delay: 0.85, dur: 2.8, size: 14, drift: 24, rot: 320, tint: '#f9a8d4' },
  { left: 61, delay: 0.95, dur: 2.7, size: 16, drift: -18, rot: 110, tint: '#fda4af' },
  { left: 76, delay: 1.1, dur: 2.5, size: 13, drift: 22, rot: 240, tint: '#fbcfe8' },
  { left: 91, delay: 0.8, dur: 2.85, size: 14, drift: -24, rot: 80, tint: '#ffffff' },
];

const SPARKLE_SEEDS = [
  { x: 18, y: 20, delay: 0.05, size: 16, color: '#fef08a' },
  { x: 82, y: 18, delay: 0.22, size: 14, color: '#fbcfe8' },
  { x: 12, y: 52, delay: 0.4, size: 12, color: '#ffffff' },
  { x: 88, y: 48, delay: 0.18, size: 17, color: '#fde047' },
  { x: 26, y: 74, delay: 0.55, size: 13, color: '#f9a8d4' },
  { x: 75, y: 72, delay: 0.32, size: 15, color: '#e9d5ff' },
  { x: 50, y: 12, delay: 0.12, size: 18, color: '#fef9c3' },
  { x: 35, y: 28, delay: 0.6, size: 11, color: '#f472b6' },
  { x: 66, y: 30, delay: 0.48, size: 12, color: '#ffffff' },
  { x: 46, y: 80, delay: 0.28, size: 13, color: '#fde68a' },
];

const HEART_STREAMS = [
  { x: 42, delay: 0.05, size: 22, dx: -18, symbol: '💗' },
  { x: 52, delay: 0.2, size: 28, dx: 12, symbol: '💖' },
  { x: 48, delay: 0.42, size: 20, dx: -8, symbol: '💕' },
  { x: 56, delay: 0.6, size: 24, dx: 24, symbol: '💓' },
  { x: 38, delay: 0.78, size: 18, dx: -26, symbol: '❤️' },
  { x: 50, delay: 0.96, size: 26, dx: 6, symbol: '💗' },
  { x: 45, delay: 1.15, size: 19, dx: -14, symbol: '✨' },
];

const NOTE_STREAMS = [
  { x: 26, delay: 0.1, size: 22, dx: -26, symbol: '♪' },
  { x: 74, delay: 0.28, size: 24, dx: 28, symbol: '♫' },
  { x: 34, delay: 0.55, size: 18, dx: -16, symbol: '♫' },
  { x: 66, delay: 0.72, size: 22, dx: 20, symbol: '♪' },
  { x: 52, delay: 0.95, size: 20, dx: 8, symbol: '✨' },
];

export const TransparentGiftStage: React.FC<TransparentGiftStageProps> = ({
  activeGift,
  trayOpen,
}) => {
  const style = useMemo(
    () => (activeGift ? inferOverlayStyle(activeGift.gift) : 'float_cute'),
    [activeGift]
  );

  if (!activeGift) return null;

  const { gift, combo, seq } = activeGift;
  const hasImage = Boolean(
    (gift.thumbnailUrl && gift.thumbnailUrl.trim() !== '') ||
      (gift.videoUrl && gift.videoUrl.trim() !== '' && gift.mediaType === 'image')
  );
  const iconUrl = hasImage ? resolveGiftIconUrl(gift) : '';
  const isTransparentCutout = hasImage && isCutoutTransparentAsset(iconUrl);
  const glowColor = ACCENT_GLOW[gift.accent] || ACCENT_GLOW.rose;

  const isGrand = style === 'rose_rain' || style === 'bouquet_love' || style === 'carousel';
  const showPetals = style === 'rose_rain' || style === 'bouquet_love';
  const showHearts = style === 'finger_heart' || style === 'bouquet_love' || style === 'heart_dome' || style === 'float_cute';
  const showNotes = style === 'voice_mic';
  const showRings = style === 'voice_mic' || style === 'heart_dome';
  const showLoveText = style === 'bouquet_love';

  // Position sits visibly above the gift tray when open, and lower-middle over the open voice room when closed
  const verticalClass = trayOpen
    ? 'bottom-[38%] sm:bottom-[40%]'
    : isGrand
      ? 'bottom-[82px] sm:bottom-[94px]'
      : 'bottom-[135px] sm:bottom-[155px]';

  const artSizeClass =
    style === 'rose_rain'
      ? trayOpen
        ? 'w-44 sm:w-56'
        : 'w-60 sm:w-72'
      : style === 'bouquet_love' || style === 'carousel'
        ? trayOpen
          ? 'w-44 sm:w-52'
          : 'w-56 sm:w-68'
        : style === 'voice_mic'
          ? trayOpen
            ? 'w-44 sm:w-52'
            : 'w-56 sm:w-64'
          : trayOpen
            ? 'w-36 sm:w-44'
            : 'w-44 sm:w-52';

  const stageAnimClass =
    style === 'rose_rain' || style === 'bouquet_love'
      ? 'animate-gift-stage-rise'
      : style === 'voice_mic'
        ? 'animate-gift-stage-tilt'
        : style === 'carousel'
          ? 'animate-gift-stage-grand'
          : 'animate-gift-stage-bounce';

  return (
    <div
      key={seq}
      className="pointer-events-none fixed inset-0 z-[52] overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Falling Rose Petal Rain across the transparent live room (for bouquets) */}
      {showPetals && (
        <div className="absolute inset-0 overflow-hidden">
          {PETAL_SEEDS.map((p, idx) => (
            <span
              key={idx}
              className="animate-gift-petal absolute -top-6 rounded-[65%_35%_70%_30%/55%_45%_55%_45%] shadow-[0_0_8px_rgba(249,168,212,0.7)]"
              style={{
                left: `${p.left}%`,
                width: `${p.size}px`,
                height: `${Math.round(p.size * 0.65)}px`,
                background: `radial-gradient(circle at 35% 35%, #ffffff, ${p.tint} 65%, rgba(244,114,182,0.85))`,
                animationDuration: `${p.dur}s`,
                animationDelay: `${p.delay}s`,
                ['--petal-drift' as string]: `${p.drift}px`,
                ['--petal-rot' as string]: `${p.rot}deg`,
              }}
            />
          ))}
        </div>
      )}

      {/* Soft Pink Floral Glow Mist along the very bottom rim for rose shower */}
      {style === 'rose_rain' && (
        <div
          className="animate-gift-mist absolute inset-x-0 bottom-0 h-32 sm:h-40"
          style={{
            background:
              'radial-gradient(ellipse 80% 90% at 50% 100%, rgba(244,114,182,0.42), rgba(251,207,232,0.16) 52%, transparent 78%)',
          }}
        />
      )}

      {/* Main Centered Transparent Floating Gift Anchor */}
      <div className={`fixed left-1/2 -translate-x-1/2 ${verticalClass} flex flex-col items-center`}>
        {/* Soft Ambient Luminous Halo (NO card/box/rectangle — pure feather light) */}
        <div
          className="animate-gift-halo absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl"
          style={{
            width: isGrand ? '280px' : '210px',
            height: isGrand ? '280px' : '210px',
            background: `radial-gradient(circle, ${glowColor} 0%, transparent 70%)`,
          }}
        />

        {/* Expanding Neon Pulse Rings (for Voice Mic & Love Dome) */}
        {showRings && (
          <>
            <span
              className="animate-gift-ring absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
              style={{
                width: '150px',
                height: '150px',
                borderColor: style === 'voice_mic' ? 'rgba(192,132,252,0.85)' : 'rgba(244,114,182,0.85)',
                boxShadow: `0 0 22px ${glowColor}`,
              }}
            />
            <span
              className="animate-gift-ring-delayed absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border"
              style={{
                width: '150px',
                height: '150px',
                borderColor: style === 'voice_mic' ? 'rgba(253,224,71,0.75)' : 'rgba(251,207,232,0.8)',
              }}
            />
          </>
        )}

        {/* Floating "I LOVE YOU" Glowing Text Banner (just like the video bouquet!) */}
        {showLoveText && (
          <div className="animate-gift-love-text relative z-20 -mb-2 sm:-mb-3 font-display text-2xl sm:text-3xl font-extrabold tracking-[0.18em] text-[#FFF1F2] whitespace-nowrap"
            style={{
              textShadow:
                '0 0 12px rgba(244,114,182,0.95), 0 0 28px rgba(236,72,153,0.85), 0 3px 10px rgba(0,0,0,0.65)',
            }}
          >
            I LOVE YOU
          </div>
        )}

        {/* Artwork Container — 100% Transparent Background */}
        <div className={`relative z-10 flex items-center justify-center ${stageAnimClass}`}>
          {hasImage ? (
            <img
              src={iconUrl}
              alt={gift.name}
              onError={(e) => {
                const target = e.currentTarget;
                const fallback = getGiftFallbackThumbnail(gift);
                if (target.src !== fallback && !target.dataset.tried) {
                  target.dataset.tried = 'true';
                  target.src = fallback;
                } else {
                  target.style.display = 'none';
                }
              }}
              className={`${artSizeClass} aspect-auto object-contain select-none`}
              style={
                isTransparentCutout
                  ? {
                      filter: `drop-shadow(0 0 22px ${glowColor}) drop-shadow(0 10px 24px rgba(0,0,0,0.45))`,
                    }
                  : {
                      borderRadius: '9999px',
                      WebkitMaskImage:
                        'radial-gradient(circle at center, #000 54%, rgba(0,0,0,0.75) 70%, transparent 98%)',
                      maskImage:
                        'radial-gradient(circle at center, #000 54%, rgba(0,0,0,0.75) 70%, transparent 98%)',
                      filter: `drop-shadow(0 0 24px ${glowColor})`,
                    }
              }
            />
          ) : (
            <span
              className="text-8xl sm:text-9xl leading-none"
              style={{
                filter: `drop-shadow(0 0 26px ${glowColor}) drop-shadow(0 8px 20px rgba(0,0,0,0.5))`,
              }}
            >
              {gift.emoji}
            </span>
          )}

          {/* Crisp Combo Pop Badge floating right beside the gift */}
          {combo > 1 && (
            <span
              className="animate-gift-combo absolute -right-4 sm:-right-8 top-1/4 font-display italic font-black text-3xl sm:text-4xl text-[#FDE047] font-mono-num"
              style={{
                textShadow:
                  '0 0 12px rgba(245,158,11,0.95), 0 3px 8px rgba(0,0,0,0.85)',
              }}
            >
              ×{combo}
            </span>
          )}

          {/* Floating Hearts Fountain */}
          {showHearts && (
            <div className="pointer-events-none absolute inset-0 overflow-visible">
              {HEART_STREAMS.slice(0, style === 'finger_heart' ? 7 : 4).map((h, i) => (
                <span
                  key={i}
                  className="animate-gift-heart-float absolute left-1/2 top-[28%]"
                  style={{
                    fontSize: `${h.size}px`,
                    marginLeft: `${h.x - 50}%`,
                    animationDelay: `${h.delay}s`,
                    ['--float-dx' as string]: `${h.dx}px`,
                    filter: 'drop-shadow(0 0 10px rgba(244,114,182,0.9))',
                  }}
                >
                  {h.symbol}
                </span>
              ))}
            </div>
          )}

          {/* Musical Notes Burst (Voice Mic card) */}
          {showNotes && (
            <div className="pointer-events-none absolute inset-0 overflow-visible">
              {NOTE_STREAMS.map((n, i) => (
                <span
                  key={i}
                  className="animate-gift-heart-float absolute left-1/2 top-[26%] font-bold text-[#FDE68A]"
                  style={{
                    fontSize: `${n.size}px`,
                    marginLeft: `${n.x - 50}%`,
                    animationDelay: `${n.delay}s`,
                    ['--float-dx' as string]: `${n.dx}px`,
                    textShadow: '0 0 12px rgba(253,224,71,0.95), 0 0 22px rgba(192,132,252,0.85)',
                  }}
                >
                  {n.symbol}
                </span>
              ))}
            </div>
          )}

          {/* Twinkling Star Sparkles floating around the gift */}
          <div className="pointer-events-none absolute -inset-8 overflow-visible">
            {SPARKLE_SEEDS.map((s, idx) => (
              <span
                key={idx}
                className="animate-gift-sparkle absolute leading-none"
                style={{
                  left: `${s.x}%`,
                  top: `${s.y}%`,
                  fontSize: `${s.size}px`,
                  color: s.color,
                  animationDelay: `${s.delay}s`,
                  textShadow: `0 0 10px ${s.color}`,
                }}
              >
                ✦
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
