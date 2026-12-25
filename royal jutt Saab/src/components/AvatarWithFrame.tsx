import React from 'react';
import { getMicWaveRingClass, type AvatarFrameId, type MicWaveId } from '../shared/decorations';
import {
  AVATAR_OPTIONS,
  type ActiveFrameVisual,
  type FrameStylePreset,
  type FrameTextFont,
  type FrameTextPosition,
} from '../shared/types';
import { handleImageFallbackError, FALLBACK_MEDIA } from '../shared/r2Media';

interface AvatarWithFrameProps {
  avatarUrl: string;
  displayName: string;
  frameId?: AvatarFrameId | string;
  frameMeta?: ActiveFrameVisual | null;
  micWaveId?: MicWaveId | string;
  speaking?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showBadgeCrest?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarWithFrameProps['size']>, string> = {
  xs: 'w-8 h-8',
  sm: 'w-9 h-9 sm:w-11 sm:h-11',
  md: 'w-12 h-12',
  lg: 'w-16 h-16 sm:w-20 sm:h-20',
  xl: 'w-20 h-20 sm:w-24 sm:h-24',
};

const FONT_CLASS_MAP: Record<FrameTextFont, string> = {
  display: 'font-display tracking-wider uppercase font-bold',
  serif: 'font-serif tracking-wide font-bold',
  modern: 'font-sans tracking-wide font-semibold',
  bold: 'font-sans font-black tracking-wider uppercase',
  mono: 'font-mono tracking-wider font-bold uppercase',
  script: 'font-serif italic font-semibold tracking-normal',
};

function getFrameOuterClasses(frameId?: string): string {
  switch (frameId) {
    case 'royal_gold':
      return 'bg-gradient-to-tr from-[#78350F] via-[#FEF08A] to-[#D4AF37] p-[2.5px] shadow-[0_0_20px_rgba(243,207,101,0.75)]';
    case 'violet_neon':
      return 'bg-gradient-to-tr from-[#22D3EE] via-[#8B5CF6] to-[#EC4899] p-[2.5px] shadow-[0_0_20px_rgba(139,92,246,0.75)]';
    case 'rose_velvet':
      return 'bg-gradient-to-tr from-[#9F1239] via-[#FB7185] to-[#FBBF24] p-[2.5px] shadow-[0_0_18px_rgba(244,63,94,0.7)]';
    case 'emerald_sultan':
      return 'bg-gradient-to-tr from-[#047857] via-[#34D399] to-[#FDE047] p-[2.5px] shadow-[0_0_20px_rgba(52,211,153,0.7)]';
    case 'svip_celestial':
      return 'bg-gradient-to-tr from-[#FEF08A] via-[#38BDF8] to-[#C084FC] p-[3px] shadow-[0_0_24px_rgba(253,224,71,0.85)]';
    case 'none':
    default:
      return 'bg-[#E9D5FF]/65 p-[1.5px]';
  }
}

function getEffectiveStyle(frameId?: string, frameMeta?: ActiveFrameVisual | null): FrameStylePreset {
  if (frameMeta?.frameStyle) return frameMeta.frameStyle;
  switch (frameId) {
    case 'violet_neon':
      return 'neon';
    case 'rose_velvet':
      return 'fashion';
    case 'emerald_sultan':
      return 'luxury';
    case 'svip_celestial':
      return 'celestial';
    default:
      return 'golden';
  }
}

function getTextPositionClass(pos: FrameTextPosition, size: NonNullable<AvatarWithFrameProps['size']>): string {
  if (pos === 'top') return '-top-2.5 left-1/2 -translate-x-1/2';
  if (pos === 'top_banner') return '-top-3 left-1/2 -translate-x-1/2 min-w-[115%] text-center';
  if (pos === 'ribbon') {
    return size === 'xl' || size === 'lg'
      ? 'bottom-0.5 left-1/2 -translate-x-1/2 min-w-[110%] text-center'
      : '-bottom-1.5 left-1/2 -translate-x-1/2 min-w-[105%] text-center';
  }
  return '-bottom-2 left-1/2 -translate-x-1/2';
}

export const AvatarWithFrame: React.FC<AvatarWithFrameProps> = ({
  avatarUrl,
  displayName,
  frameId = 'none',
  frameMeta = null,
  micWaveId = 'classic_gold',
  speaking = false,
  size = 'md',
  showBadgeCrest = true,
  className = '',
}) => {
  const sizeClass = SIZE_CLASSES[size];
  const waveClass = getMicWaveRingClass(micWaveId);
  const isCustomFrame = Boolean(frameMeta || (frameId && frameId.startsWith('custom:')));
  const showOrnateRing = (frameId !== 'none' || isCustomFrame) && !frameMeta?.frameImageUrl;
  const frameOuter = isCustomFrame ? 'p-[3px]' : getFrameOuterClasses(frameId);
  const stylePreset = getEffectiveStyle(frameId, frameMeta);

  const safeGradientId = `ornate-${(frameMeta?.id || frameId || 'none').replace(/[^a-zA-Z0-9_-]/g, '_')}-${size}`;
  const startColor =
    frameMeta?.primaryColor ||
    (frameId === 'violet_neon'
      ? '#22D3EE'
      : frameId === 'rose_velvet'
        ? '#FB7185'
        : frameId === 'emerald_sultan'
          ? '#34D399'
          : '#FFF3B0');
  const midColor =
    frameMeta?.secondaryColor ||
    (frameId === 'violet_neon'
      ? '#A855F7'
      : frameId === 'rose_velvet'
        ? '#F59E0B'
        : frameId === 'emerald_sultan'
          ? '#FDE047'
          : '#D4AF37');

  const displayLabel =
    frameMeta?.customText?.trim() ||
    frameMeta?.badgeLabel?.trim() ||
    (frameId === 'svip_celestial'
      ? 'SVIP1'
      : frameId === 'royal_gold'
        ? 'VIP10'
        : frameId === 'emerald_sultan'
          ? 'SULTAN'
          : frameId === 'rose_velvet'
            ? 'CP STAR'
            : frameId === 'violet_neon'
              ? 'NEON'
              : null);

  const fontKey: FrameTextFont = frameMeta?.textFont || 'display';
  const textPosition: FrameTextPosition = frameMeta?.textPosition || 'bottom';
  const textColor = frameMeta?.textColor || '#140826';
  const textBgColor = frameMeta?.textBgColor || '';
  const baseTextSize = Math.max(7, Math.min(16, Number(frameMeta?.textSize ?? 9) || 9));
  const computedFontPx =
    size === 'xl'
      ? Math.max(9, baseTextSize + 1)
      : size === 'lg'
        ? baseTextSize
        : size === 'md'
          ? Math.max(7.5, Math.min(10, baseTextSize - 1))
          : 7;

  const animClass =
    frameMeta?.animationStyle === 'pulse'
      ? 'animate-pulse'
      : frameMeta?.animationStyle === 'aurora'
        ? 'animate-frame-aurora'
        : frameMeta?.animationStyle === 'crown_rain'
          ? 'animate-frame-float'
          : frameMeta?.animationStyle === 'shimmer'
            ? 'animate-frame-shimmer'
            : '';

  const showPlate =
    showBadgeCrest &&
    Boolean(displayLabel) &&
    (size === 'md' || size === 'lg' || size === 'xl' || (size === 'sm' && Boolean(frameMeta?.customText)));

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${sizeClass} ${className}`}>
      {/* Animated Mic Wave Sound Rings when speaking */}
      {speaking && (
        <>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-1.5 rounded-full border-2 animate-ping opacity-70 ${waveClass}`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-0.5 rounded-full border-2 animate-pulse ${waveClass}`}
          />
        </>
      )}

      {/* Custom Uploaded PNG / GIF / WebP High-Quality Frame Overlay */}
      {frameMeta?.frameImageUrl && (
        <img
          src={frameMeta.frameImageUrl}
          alt=""
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-[20%] w-[140%] h-[140%] object-contain z-20 drop-shadow-[0_3px_10px_rgba(0,0,0,0.85)] ${animClass}`}
        />
      )}

      {/* Ornate High-Definition Metallic SVG Frame Overlay */}
      {showOrnateRing && (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          className={`pointer-events-none absolute -inset-[17%] w-[134%] h-[134%] z-20 drop-shadow-[0_3px_8px_rgba(0,0,0,0.9)] ${animClass}`}
        >
          <defs>
            <linearGradient id={safeGradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={startColor} />
              <stop offset="50%" stopColor={midColor} />
              <stop offset="100%" stopColor={startColor} />
            </linearGradient>
          </defs>

          {/* Outer style ring */}
          <circle
            cx="50"
            cy="50"
            r="44.5"
            fill="none"
            stroke={`url(#${safeGradientId})`}
            strokeWidth={stylePreset === 'modern' ? '2.4' : stylePreset === 'neon' ? '3.5' : '3.2'}
            strokeDasharray={
              stylePreset === 'neon'
                ? '10 3'
                : stylePreset === 'modern'
                  ? '26 4'
                  : 'none'
            }
          />
          {/* Inner metallic bevel */}
          <circle
            cx="50"
            cy="50"
            r="39.5"
            fill="none"
            stroke={`url(#${safeGradientId})`}
            strokeWidth="1.2"
            opacity="0.88"
          />

          {/* Golden / Royal Gold: Imperial crown + royal wings */}
          {(stylePreset === 'golden' || stylePreset === 'royal_gold') && (
            <>
              <path
                d="M34 10 L41 2 L50 9 L59 2 L66 10 L61 16 L39 16 Z"
                fill={`url(#${safeGradientId})`}
                stroke="#1A0933"
                strokeWidth="1.2"
              />
              <path
                d="M6 51 Q0 36 10 25 Q8 38 12 49 Z M94 51 Q100 36 90 25 Q92 38 88 49 Z"
                fill={`url(#${safeGradientId})`}
                opacity="0.95"
              />
              <circle cx="19" cy="19" r="2.6" fill="#FEF08A" />
              <circle cx="81" cy="19" r="2.6" fill="#FEF08A" />
            </>
          )}

          {/* Diamond: Faceted crystals all around */}
          {stylePreset === 'diamond' && (
            <>
              <polygon points="50,1 58,9 50,16 42,9" fill={startColor} stroke={midColor} strokeWidth="1.2" />
              <polygon points="18,14 23,19 18,24 13,19" fill="#FFFFFF" opacity="0.95" />
              <polygon points="82,14 87,19 82,24 77,19" fill="#FFFFFF" opacity="0.95" />
              <polygon points="4,50 10,44 14,50 10,56" fill={startColor} stroke={midColor} strokeWidth="1" />
              <polygon points="96,50 90,44 86,50 90,56" fill={startColor} stroke={midColor} strokeWidth="1" />
              <polygon points="19,77 24,82 19,87 14,82" fill="#E0F2FE" />
              <polygon points="81,77 86,82 81,87 76,82" fill="#E0F2FE" />
            </>
          )}

          {/* Neon: Cyber arcs & angled side fins */}
          {stylePreset === 'neon' && (
            <>
              <path d="M12 30 L4 50 L12 70" fill="none" stroke={startColor} strokeWidth="2.6" strokeLinecap="round" />
              <path d="M88 30 L96 50 L88 70" fill="none" stroke={midColor} strokeWidth="2.6" strokeLinecap="round" />
              <circle cx="50" cy="5.5" r="3" fill={startColor} />
              <circle cx="14" cy="22" r="2" fill={midColor} />
              <circle cx="86" cy="22" r="2" fill={startColor} />
            </>
          )}

          {/* Luxury: Emerald/Gold laurels & jewelled crest */}
          {stylePreset === 'luxury' && (
            <>
              <path
                d="M36 9 L44 3 L50 10 L56 3 L64 9 L59 15 L41 15 Z"
                fill={`url(#${safeGradientId})`}
                stroke="#06281E"
                strokeWidth="1"
              />
              <path d="M10 68 Q2 50 10 32 Q14 48 14 64 Z M90 68 Q98 50 90 32 Q86 48 86 64 Z" fill={`url(#${safeGradientId})`} />
              <circle cx="50" cy="8" r="2.2" fill="#FEF08A" />
              <circle cx="12" cy="50" r="2.5" fill="#FEF08A" />
              <circle cx="88" cy="50" r="2.5" fill="#FEF08A" />
            </>
          )}

          {/* Fashion / Floral: Soft layered petals & bow accent */}
          {(stylePreset === 'fashion' || stylePreset === 'floral') && (
            <>
              <circle cx="50" cy="7" r="4" fill={startColor} />
              <circle cx="42" cy="10" r="3" fill={midColor} />
              <circle cx="58" cy="10" r="3" fill={midColor} />
              <circle cx="11" cy="36" r="3.2" fill={startColor} opacity="0.95" />
              <circle cx="89" cy="36" r="3.2" fill={startColor} opacity="0.95" />
              <circle cx="11" cy="64" r="3.2" fill={midColor} opacity="0.9" />
              <circle cx="89" cy="64" r="3.2" fill={midColor} opacity="0.9" />
              <circle cx="24" cy="16" r="2.4" fill="#FFF1F2" />
              <circle cx="76" cy="16" r="2.4" fill="#FFF1F2" />
            </>
          )}

          {/* Celestial: Sweeping feathered wings & stars */}
          {stylePreset === 'celestial' && (
            <>
              <path
                d="M36 9 L42 2 L50 8 L58 2 L64 9 L59 15 L41 15 Z"
                fill={`url(#${safeGradientId})`}
              />
              <path
                d="M4 49 Q-1 30 12 18 Q9 34 13 48 Z M96 49 Q101 30 88 18 Q91 34 87 48 Z"
                fill={`url(#${safeGradientId})`}
              />
              <path
                d="M8 62 Q1 50 10 38 Q9 51 14 59 Z M92 62 Q99 50 90 38 Q91 51 86 59 Z"
                fill={`url(#${safeGradientId})`}
                opacity="0.82"
              />
              <circle cx="20" cy="14" r="2.4" fill="#FFFFFF" />
              <circle cx="80" cy="14" r="2.4" fill="#FFFFFF" />
              <circle cx="50" cy="5.5" r="2.2" fill="#FFFFFF" />
            </>
          )}

          {/* Fire: Stylized blaze horns & ember sparks */}
          {stylePreset === 'fire' && (
            <>
              <path
                d="M35 12 Q42 0 50 9 Q58 0 65 12 L59 16 L41 16 Z"
                fill={`url(#${safeGradientId})`}
              />
              <path
                d="M6 52 Q0 34 12 22 Q9 38 15 48 Z M94 52 Q100 34 88 22 Q91 38 85 48 Z"
                fill={`url(#${safeGradientId})`}
              />
              <circle cx="15" cy="68" r="2.6" fill="#FEF08A" />
              <circle cx="85" cy="68" r="2.6" fill="#FEF08A" />
              <circle cx="50" cy="8" r="2.1" fill="#FEF08A" />
            </>
          )}

          {/* Modern: Clean minimal geometric corners */}
          {stylePreset === 'modern' && (
            <>
              <circle cx="50" cy="5.5" r="2.8" fill={startColor} />
              <circle cx="5" cy="50" r="2.2" fill={midColor} />
              <circle cx="95" cy="50" r="2.2" fill={midColor} />
            </>
          )}
        </svg>
      )}

      {/* Framed Circular Avatar */}
      <div
        className={`w-full h-full rounded-full ${frameOuter} relative z-10`}
        style={
          isCustomFrame
            ? {
                background: `linear-gradient(135deg, ${startColor}, ${midColor})`,
                boxShadow: `0 0 18px ${startColor}99`,
              }
            : undefined
        }
      >
        <div className="w-full h-full rounded-full overflow-hidden bg-[#120A24]">
          <img
            src={avatarUrl || AVATAR_OPTIONS[0].url}
            alt={displayName}
            referrerPolicy="no-referrer"
            onError={(e) => handleImageFallbackError(e, FALLBACK_MEDIA.avatarEmperor)}
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {/* Custom Name / VIP / SVIP Nameplate */}
      {showPlate && displayLabel && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute z-30 px-2 py-[1px] rounded-full border border-[#190B3A] shadow-md whitespace-nowrap max-w-[140%] truncate ${getTextPositionClass(
            textPosition,
            size
          )} ${FONT_CLASS_MAP[fontKey]}`}
          style={{
            fontSize: `${computedFontPx}px`,
            lineHeight: 1.25,
            color: textBgColor ? textColor : '#140826',
            background: textBgColor
              ? textBgColor
              : `linear-gradient(90deg, ${startColor}, ${midColor})`,
            borderColor: startColor,
          }}
        >
          {displayLabel}
        </span>
      )}
    </div>
  );
};
