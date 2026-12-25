import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GripVertical, Maximize2, Mic, MicOff, Music2, Radio, Volume2, VolumeX, X } from 'lucide-react';
import { AVATAR_OPTIONS, type RoomMember, type RoomMusicState, type RoomSummary } from '../shared/types';
import { handleImageFallbackError, FALLBACK_MEDIA, resolveRoomCoverUrl } from '../shared/r2Media';

interface MinimizedRoomWidgetProps {
  room: RoomSummary;
  members: RoomMember[];
  currentUserId: string;
  music: RoomMusicState;
  speakerMuted: boolean;
  onExpand: () => void;
  onLeave: () => void;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
}

export const MinimizedRoomWidget: React.FC<MinimizedRoomWidgetProps> = ({
  room,
  members,
  currentUserId,
  music,
  speakerMuted,
  onExpand,
  onLeave,
  onToggleMic,
  onToggleSpeaker,
}) => {
  const widgetRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const clampPosition = useCallback((x: number, y: number) => {
    const el = widgetRef.current;
    const width = el ? el.offsetWidth : Math.min(356, window.innerWidth - 24);
    const height = el ? el.offsetHeight : 72;
    const isMobile = window.innerWidth < 768;
    const minX = 8;
    const maxX = Math.max(minX, window.innerWidth - width - 8);
    const minY = 64;
    const bottomReserve = isMobile ? 76 : 12;
    const maxY = Math.max(minY, window.innerHeight - height - bottomReserve);
    return {
      x: Math.min(maxX, Math.max(minX, x)),
      y: Math.min(maxY, Math.max(minY, y)),
    };
  }, []);

  useLayoutEffect(() => {
    const el = widgetRef.current;
    const width = el ? el.offsetWidth : Math.min(356, window.innerWidth - 24);
    const height = el ? el.offsetHeight : 72;
    const isMobile = window.innerWidth < 768;
    const defaultX = Math.max(8, window.innerWidth - width - 12);
    const defaultY = Math.max(64, window.innerHeight - height - (isMobile ? 80 : 18));
    setPos((curr) => (curr ? clampPosition(curr.x, curr.y) : clampPosition(defaultX, defaultY)));
  }, [clampPosition]);

  useEffect(() => {
    const onResize = () => {
      setPos((curr) => (curr ? clampPosition(curr.x, curr.y) : curr));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [clampPosition]);

  const speakers = members.filter((m) => m.seatIndex !== null);
  const speakerCount = speakers.length;
  const activeSpeakers = speakers.filter((m) => m.isSpeaking && !m.isMuted);
  const myMember = members.find((m) => m.userId === currentUserId);
  const hostMember = members.find((m) => m.isHost) || members[0];
  const roomAvatar = room.coverUrl ? resolveRoomCoverUrl(room) : (hostMember?.avatarUrl || AVATAR_OPTIONS[0].url);
  const amSeated = myMember?.seatIndex !== null && myMember?.seatIndex !== undefined;
  const myMicLive = Boolean(amSeated && !myMember?.isMuted);

  const someoneTalking = activeSpeakers.length > 0;
  const statusText = someoneTalking
    ? `Speaking: ${activeSpeakers[0].displayName}${activeSpeakers.length > 1 ? ` +${activeSpeakers.length - 1}` : ''}`
    : music.isPlaying && music.customTitle
      ? music.customTitle
      : amSeated
        ? myMicLive
          ? 'Mic Live'
          : 'Mic Muted'
        : speakerCount > 0
          ? 'Listening Live'
          : 'Tap to Reopen';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (!pos) return;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      drag.moved = true;
      setIsDragging(true);
    }
    if (drag.moved) {
      setPos(clampPosition(drag.origX + dx, drag.origY + dy));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const wasMoved = drag.moved;
    dragRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (!wasMoved) {
      onExpand();
    }
  };

  return (
    <div
      ref={widgetRef}
      role="region"
      aria-label={`Minimized voice room ${room.name}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        dragRef.current = null;
        setIsDragging(false);
      }}
      style={
        pos
          ? {
              left: 0,
              top: 0,
              transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
            }
          : {
              right: 12,
              bottom: 80,
            }
      }
      className={`fixed z-50 w-[calc(100vw-24px)] max-w-[364px] rounded-2xl bg-[#150E26]/95 backdrop-blur-md border shadow-2xl touch-none select-none transition-shadow ${
        someoneTalking
          ? 'border-[#F3CF65] shadow-[0_12px_32px_rgba(212,175,55,0.28)]'
          : 'border-[#D4AF37]/45 shadow-[0_12px_28px_rgba(0,0,0,0.65)]'
      } ${isDragging ? 'cursor-grabbing scale-[1.01]' : 'cursor-grab'}`}
    >
      <div className="px-2.5 py-2 flex items-center gap-2">
        {/* Drag Handle + Host Room Avatar */}
        <div className="flex items-center gap-1 shrink-0 text-[#8E83A8]">
          <GripVertical className="w-4 h-4" aria-hidden="true" />
          <div className="relative shrink-0">
            <img
              src={roomAvatar}
              alt={room.name}
              referrerPolicy="no-referrer"
              onError={(e) => handleImageFallbackError(e, FALLBACK_MEDIA.avatarEmperor)}
              className={`w-10 h-10 rounded-full object-cover border-2 ${
                someoneTalking || music.isPlaying
                  ? 'border-[#F3CF65] shadow-[0_0_12px_rgba(243,207,101,0.45)]'
                  : 'border-[#7C3AED]/70'
              }`}
            />
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#150E26] border border-[#D4AF37]/70 flex items-center justify-center text-[#F3CF65]"
            >
              <Radio className="w-2.5 h-2.5" />
            </span>
          </div>
        </div>

        {/* Room Name, Live Status & Member Count (Tap anywhere to Reopen) */}
        <div className="flex-1 min-w-0 text-left">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-display text-xs sm:text-sm font-bold text-[#F3CF65] truncate">
              {room.name}
            </span>
            {music.isPlaying && (
              <Music2 className="w-3 h-3 text-[#67E8F9] shrink-0" aria-label="Music playing" />
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[#D6CEE8] truncate">
            <span className={someoneTalking ? 'text-[#F3CF65] font-semibold truncate' : 'truncate'}>
              {statusText}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num text-[#A89EC0] shrink-0">
              {members.length || 1} live · {speakerCount}/{room.maxSeats} mics
            </span>
          </div>
        </div>

        {/* Interactive Controls (Touch >= 44px hit targets, prevent drag/expand propagation) */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onToggleMic();
            }}
            title={amSeated ? (myMicLive ? 'Mute mic' : 'Unmute mic') : 'Take mic seat'}
            aria-label={amSeated ? (myMicLive ? 'Mute microphone' : 'Unmute microphone') : 'Join mic stage'}
            className={`min-h-[44px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors ${
              myMicLive
                ? 'bg-[#D4AF37] text-[#09080D] hover:bg-[#F3CF65]'
                : amSeated
                  ? 'bg-rose-600/85 text-white hover:bg-rose-500'
                  : 'bg-[#221640] text-[#C4B5FD] hover:text-white border border-white/10'
            }`}
          >
            {myMicLive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSpeaker();
            }}
            title={speakerMuted ? 'Unmute room audio' : 'Mute room audio'}
            aria-label={speakerMuted ? 'Unmute room speaker audio' : 'Mute room speaker audio'}
            className={`min-h-[44px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors border ${
              speakerMuted
                ? 'bg-rose-950/80 border-rose-500/40 text-rose-200 hover:bg-rose-900'
                : 'bg-[#221640] border-white/10 text-[#E6DFF5] hover:border-[#D4AF37]/50'
            }`}
          >
            {speakerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onExpand();
            }}
            title="Reopen room"
            aria-label="Reopen full voice room"
            className="min-h-[44px] min-w-[40px] rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white flex items-center justify-center transition-colors"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onLeave();
            }}
            title="Leave voice room"
            aria-label="Close and leave voice room"
            className="min-h-[44px] min-w-[40px] rounded-xl bg-rose-950/80 border border-rose-500/40 hover:bg-rose-700 text-rose-200 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
