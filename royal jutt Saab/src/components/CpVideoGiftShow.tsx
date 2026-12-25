import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import type { GiftCelebrationPayload } from '../shared/types';
import { getGiftFallbackThumbnail } from '../shared/r2Media';

interface CpVideoGiftShowProps {
  celebration: GiftCelebrationPayload;
  muted: boolean;
  onToggleMute: () => void;
  onClose: () => void;
}

const SHOW_DURATION_MS = 6500;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  color: string;
}

const THEME_PALETTES: Record<
  string,
  { colors: string[]; glow: string; label: string }
> = {
  pearl: {
    colors: ['#E0F2FE', '#BAE6FD', '#FDE68A', '#FFFFFF'],
    glow: 'rgba(186, 230, 253, 0.65)',
    label: 'CP Pearl Sanctuary',
  },
  aurora: {
    colors: ['#34D399', '#38BDF8', '#A855F7', '#E0F2FE'],
    glow: 'rgba(56, 189, 248, 0.65)',
    label: 'CP Aurora Waltz',
  },
  cosmic: {
    colors: ['#C084FC', '#E9D5FF', '#38BDF8', '#FDE68A'],
    glow: 'rgba(192, 132, 252, 0.7)',
    label: 'CP Cosmic Crescent',
  },
  lantern: {
    colors: ['#FDE047', '#FB923C', '#F59E0B', '#FEF08A'],
    glow: 'rgba(251, 146, 60, 0.7)',
    label: 'CP Lantern Gala',
  },
  rose: {
    colors: ['#F9A8D4', '#FDA4AF', '#FDE68A', '#FFF1F2'],
    glow: 'rgba(244, 114, 182, 0.65)',
    label: 'CP Rose Garden',
  },
  cloud: {
    colors: ['#FDE047', '#FEF08A', '#FFFFFF', '#F59E0B'],
    glow: 'rgba(253, 224, 71, 0.75)',
    label: 'CP Sovereign Sky',
  },
};

export const CpVideoGiftShow: React.FC<CpVideoGiftShowProps> = ({
  celebration,
  muted,
  onToggleMute,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [progress, setProgress] = useState(0);
  const themeKey = celebration.gift.effectTheme || 'cosmic';
  const palette = THEME_PALETTES[themeKey] || THEME_PALETTES.cosmic;

  useEffect(() => {
    const start = performance.now();
    let rafId = 0;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      if (!canvas) return;
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
    };
    resize();
    window.addEventListener('resize', resize);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    let imgReady = false;
    img.onload = () => {
      imgReady = true;
    };
    img.onerror = () => {
      const fallback = getGiftFallbackThumbnail(celebration.gift);
      if (img.src !== fallback && !img.dataset?.tried) {
        if (!img.dataset) (img as unknown as { dataset: Record<string, string> }).dataset = {};
        img.dataset.tried = 'true';
        img.src = fallback;
      }
    };
    if (celebration.gift.thumbnailUrl) {
      img.src = celebration.gift.thumbnailUrl;
    } else {
      img.src = getGiftFallbackThumbnail(celebration.gift);
    }

    const particles: Particle[] = Array.from({ length: 58 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.0014,
      vy: themeKey === 'lantern' || themeKey === 'pearl' ? -0.0015 - Math.random() * 0.002 : 0.0008 + Math.random() * 0.0016,
      size: 2.5 + Math.random() * 7,
      alpha: 0.35 + Math.random() * 0.65,
      phase: i * 0.7,
      color: palette.colors[i % palette.colors.length],
    }));

    const renderFrame = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(elapsed / SHOW_DURATION_MS, 1);
      setProgress(t);

      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        // Background ambient wash
        ctx.fillStyle = '#07040E';
        ctx.fillRect(0, 0, w, h);

        // Cinematic Ken Burns animated zoom + subtle pan on the CP artwork
        if (imgReady && img.naturalWidth > 0) {
          const scale = 1.04 + Math.sin(t * Math.PI * 0.85) * 0.08 + t * 0.08;
          const imgRatio = img.naturalWidth / img.naturalHeight;
          const viewRatio = w / h;
          let drawW = w * scale;
          let drawH = h * scale;
          if (viewRatio > imgRatio) {
            drawH = drawW / imgRatio;
          } else {
            drawW = drawH * imgRatio;
          }
          const panX = Math.sin(t * Math.PI) * w * 0.025;
          const panY = Math.cos(t * Math.PI * 0.7) * h * 0.02;
          const dx = (w - drawW) / 2 + panX;
          const dy = (h - drawH) / 2 + panY;

          ctx.save();
          ctx.globalAlpha = Math.min(1, t * 4) * (t > 0.9 ? Math.max(0, (1 - t) * 10) : 1);
          ctx.drawImage(img, dx, dy, drawW, drawH);
          ctx.restore();
        }

        // Subtle atmospheric radial spotlight
        const grad = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.08, w * 0.5, h * 0.48, Math.max(w, h) * 0.72);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, 'rgba(8,4,18,0.68)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Animated particles matched to CP theme
        for (const p of particles) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y < -0.05) p.y = 1.05;
          if (p.y > 1.05) p.y = -0.05;
          if (p.x < -0.05) p.x = 1.05;
          if (p.x > 1.05) p.x = -0.05;

          const px = p.x * w;
          const py = p.y * h;
          const pulse = 0.65 + 0.35 * Math.sin(now * 0.004 + p.phase);

          ctx.save();
          ctx.globalAlpha = p.alpha * pulse * (t > 0.9 ? Math.max(0, (1 - t) * 10) : 1);
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 12 * dpr;

          if (themeKey === 'lantern') {
            // Soft floating golden sky lantern shape
            const lw = p.size * 1.4 * dpr;
            const lh = p.size * 2 * dpr;
            ctx.beginPath();
            ctx.roundRect(px - lw / 2, py - lh / 2, lw, lh, 4 * dpr);
            ctx.fill();
          } else if (themeKey === 'rose') {
            // Soft tilted rose petal
            ctx.translate(px, py);
            ctx.rotate(now * 0.0015 + p.phase);
            ctx.beginPath();
            ctx.ellipse(0, 0, p.size * dpr, p.size * 0.55 * dpr, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Luminous orb / pearl / stardust
            ctx.beginPath();
            ctx.arc(px, py, p.size * 0.75 * dpr, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      if (t >= 1) {
        onClose();
        return;
      }
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [celebration.gift.thumbnailUrl, themeKey, palette.colors, onClose]);

  return (
    <div className="fixed inset-0 z-[60] bg-black overflow-hidden">
      <canvas ref={canvasRef} className="w-full h-full block" />

      {/* Top Gradient Scrim with CP Title, Sound & Close */}
      <div className="fixed top-0 inset-x-0 z-10 bg-gradient-to-b from-black/85 via-black/45 to-transparent px-4 pt-4 pb-10 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-3xl shrink-0">{celebration.gift.emoji}</span>
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-[#F9A8D4]">
              {palette.label}
            </div>
            <div className="text-sm sm:text-base font-bold text-[#F3CF65] truncate">
              {celebration.senderName} 💞 {celebration.receiverName}
            </div>
            <div className="text-xs text-white font-semibold truncate">
              {celebration.gift.name} ·{' '}
              <span className="font-mono-num text-[#FDE68A]">
                {celebration.gift.cost.toLocaleString()} Royal Coins
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute gift sound' : 'Mute gift sound'}
            className="min-w-[44px] min-h-[44px] rounded-full bg-black/55 border border-white/25 text-white flex items-center justify-center backdrop-blur-sm"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CP gift show"
            className="min-w-[44px] min-h-[44px] rounded-full bg-black/65 border border-[#F3CF65]/60 text-white flex items-center justify-center backdrop-blur-sm"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Bottom Cinematic Couple Crest & One-Time Progress Bar */}
      <div className="fixed bottom-0 inset-x-0 z-10 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-5 pb-6 pt-12 space-y-3">
        <div className="max-w-md mx-auto rounded-2xl bg-[#1A0B34]/80 border border-[#F3CF65]/45 px-4 py-3 backdrop-blur-md text-center shadow-2xl">
          <div className="text-[11px] font-semibold text-[#F9A8D4]">
            CP Bond Tribute · +50% Bonus Royal XP
          </div>
          <div className="font-display text-base sm:text-lg font-extrabold text-[#F3CF65] truncate mt-0.5">
            {celebration.senderName} ❤️ {celebration.receiverName}
          </div>
        </div>

        <div className="max-w-md mx-auto h-1.5 rounded-full bg-white/20 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#EC4899] via-[#F3CF65] to-[#A855F7] transition-none"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
      </div>
    </div>
  );
};
