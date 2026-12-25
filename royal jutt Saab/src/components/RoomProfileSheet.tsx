import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  Copy,
  Edit3,
  Gift,
  Megaphone,
  Shield,
  Users,
  X,
} from 'lucide-react';
import type { RoomMember, RoomSummary } from '../shared/types';
import { fetchRoomContributionsApi } from '../services/api';
import { AvatarWithFrame } from './AvatarWithFrame';
import {
  resolveRoomCoverUrl,
  getRoomCoverFallback,
  handleImageFallbackError,
} from '../shared/r2Media';

interface RoomProfileSheetProps {
  open: boolean;
  room: RoomSummary;
  members: RoomMember[];
  fallbackCover: string;
  canEdit: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  onOpenRewards: () => void;
  onSelectMember: (member: RoomMember) => void;
  onNotify: (msg: string) => void;
}

export const RoomProfileSheet: React.FC<RoomProfileSheetProps> = ({
  open,
  room,
  members,
  fallbackCover,
  canEdit,
  onClose,
  onOpenSettings,
  onOpenRewards,
  onSelectMember,
  onNotify,
}) => {
  const [tab, setTab] = useState<'profile' | 'member'>('profile');
  const [roomValue, setRoomValue] = useState(0);
  const [level, setLevel] = useState(1);
  const [levelFloor, setLevelFloor] = useState(0);
  const [levelNext, setLevelNext] = useState(100_000);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetchRoomContributionsApi(room.id, 'month')
      .then((res) => {
        if (!active) return;
        setRoomValue(res.roomValueAllTime || 0);
        setLevel(res.level || 1);
        setLevelFloor(res.levelFloor || 0);
        setLevelNext(res.levelNext || 100_000);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, room.id]);

  if (!open) return null;

  const shortId = room.roomNumber || room.id.replace(/^lounge-/, '').slice(0, 8);
  const progressPct = Math.max(
    4,
    Math.min(100, Math.round(((roomValue - levelFloor) / Math.max(1, levelNext - levelFloor)) * 100))
  );

  const ownerMembers = members.filter((m) => m.isHost || (room.hostId && m.userId === room.hostId));
  const staffSet = new Set(room.assignedStaffIds || []);
  const adminMembers = members.filter(
    (m) => !ownerMembers.some((o) => o.userId === m.userId) && (staffSet.has(m.userId) || m.role === 'admin' || m.role === 'super_admin' || m.role === 'manager')
  );
  const regularMembers = members.filter(
    (m) =>
      !ownerMembers.some((o) => o.userId === m.userId) &&
      !adminMembers.some((a) => a.userId === m.userId)
  );

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(shortId);
      onNotify(`Copied Room ID: ${shortId}`);
    } catch {
      onNotify(`Room ID: ${shortId}`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/72 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[82dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-gradient-to-b from-[#2A0E73] via-[#1B0848] to-[#11042F] border-t-2 border-x border-[#818CF8]/75 shadow-[0_-10px_40px_rgba(129,140,248,0.4)] overflow-hidden"
      >
        {/* Top Header */}
        <div className="relative px-4 pt-4 pb-2 flex items-center justify-center shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close room profile"
            className="absolute left-3 top-3 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
          >
            <X className="w-4 h-4" />
          </button>
          <h3 className="text-base sm:text-lg font-extrabold tracking-wide text-white truncate max-w-[68%] flex items-center gap-1.5">
            <span className="truncate">{room.name}</span>
          </h3>
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              aria-label="Open room settings"
              className="absolute right-3 top-3 w-9 h-9 rounded-full bg-gradient-to-br from-[#FDE047]/30 to-[#A855F7]/40 border border-[#FDE047]/60 flex items-center justify-center text-[#FDE047] hover:scale-105 transition-transform"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Cover + ID Row */}
        <div className="px-4 pb-3 flex items-center gap-3.5 shrink-0">
          <img
            src={resolveRoomCoverUrl(room)}
            alt={room.name}
            referrerPolicy="no-referrer"
            onError={(e) => handleImageFallbackError(e, getRoomCoverFallback(room.themeId))}
            className="w-16 h-16 rounded-2xl object-cover border-2 border-[#C084FC]/70 shadow-lg shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-xs text-[#D8B4FE] truncate">{room.category} · {room.maxSeats} Mic Seats</div>
            <button
              type="button"
              onClick={copyId}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs font-mono-num text-white"
            >
              <span>ID: {shortId}</span>
              <Copy className="w-3.5 h-3.5 text-[#FDE047]" />
            </button>
          </div>
        </div>

        {/* Profile | Member Toggle */}
        <div className="px-4 pb-3 shrink-0">
          <div className="grid grid-cols-2 p-1 rounded-full bg-[#3A0E7A]/80 border border-white/15">
            {([
              { id: 'profile', label: 'Profile' },
              { id: 'member', label: 'Member' },
            ] as const).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[38px] rounded-full text-sm font-bold transition-all ${
                    active
                      ? 'bg-gradient-to-r from-[#D946EF] to-[#EC4899] text-white shadow-[0_0_14px_rgba(232,121,249,0.5)]'
                      : 'text-[#E9D5FF]/80 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-[220px] overflow-y-auto px-4 pb-6 space-y-3.5">
          {tab === 'profile' ? (
            <>
              {/* Twin Cards: Room Value & Members */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-gradient-to-br from-[#2B1266]/90 to-[#1A0B42]/90 border border-[#A855F7]/35 p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-[#E9D5FF]">Room Value</div>
                  <div className="flex items-center justify-between text-xs font-extrabold">
                    <span className="text-[#FDE047]">LV {level}</span>
                    <span className="text-[#C4B5FD]">LV {level + 1}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#0C0420] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#D946EF] via-[#F472B6] to-[#FDE047]"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <div className="text-[10px] font-mono-num text-[#C4B5FD] truncate tabular-nums">
                    {roomValue.toLocaleString()}/{levelNext.toLocaleString()}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setTab('member')}
                  className="rounded-2xl bg-gradient-to-br from-[#2B1266]/90 to-[#1A0B42]/90 border border-[#A855F7]/35 p-3.5 flex flex-col justify-between text-center hover:border-[#FDE047]/60 transition-colors"
                >
                  <div className="text-xs font-bold text-[#E9D5FF] text-left">Members</div>
                  <div className="text-3xl font-extrabold text-white tabular-nums py-1">
                    {members.length}
                  </div>
                  <div className="text-[11px] text-[#C4B5FD]">Current members</div>
                </button>
              </div>

              {/* Room Rewards Banner */}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRewards();
                }}
                className="w-full rounded-2xl bg-gradient-to-r from-[#6D28D9] via-[#C026D3] to-[#7C3AED] border border-[#F5D0FE]/50 px-4 py-4 flex items-center justify-between shadow-[0_6px_24px_rgba(192,38,211,0.4)] hover:brightness-110 transition-all"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center border border-[#FDE047]/60">
                    <Gift className="w-6 h-6 text-[#FDE047]" />
                  </div>
                  <div className="text-left">
                    <div className="font-display text-lg font-extrabold text-white tracking-wide">
                      Room Rewards
                    </div>
                    <div className="text-[11px] text-[#F5D0FE]">
                      Send gifts &amp; level up this room
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-white" />
              </button>

              {/* Announcement */}
              <div className="rounded-2xl bg-[#1A0940]/90 border border-white/10 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#F5D0FE]">
                  <Megaphone className="w-4 h-4 text-[#FDE047]" />
                  <span>Announcement</span>
                </div>
                <p className="text-sm text-[#EDE9FE] leading-relaxed">
                  {room.announcement || "Welcome everyone! Let's chat and have fun together."}
                </p>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              {ownerMembers.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-center text-xs font-bold text-[#D8B4FE] uppercase tracking-wider">
                    Owner
                  </div>
                  {ownerMembers.map((m) => (
                    <button
                      key={m.userId}
                      type="button"
                      onClick={() => onSelectMember(m)}
                      className="w-full px-3 py-2.5 rounded-2xl bg-gradient-to-r from-[#3B1782] to-[#28105C] border border-[#FDE047]/40 flex items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarWithFrame
                          avatarUrl={m.avatarUrl}
                          displayName={m.displayName}
                          frameId={m.decorations?.frame}
                          frameMeta={m.activeFrameMeta}
                          size="sm"
                          showBadgeCrest={false}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">{m.displayName}</div>
                          <div className="text-[11px] font-mono-num text-[#C4B5FD] truncate">{m.username}</div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-[#D4AF37] text-[#09080D] text-[10px] font-extrabold shrink-0">
                        OWNER
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {adminMembers.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-center text-xs font-bold text-[#D8B4FE] uppercase tracking-wider">
                    Admin
                  </div>
                  {adminMembers.map((m) => (
                    <button
                      key={m.userId}
                      type="button"
                      onClick={() => onSelectMember(m)}
                      className="w-full px-3 py-2.5 rounded-2xl bg-[#240F57] border border-[#A855F7]/35 flex items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarWithFrame
                          avatarUrl={m.avatarUrl}
                          displayName={m.displayName}
                          frameId={m.decorations?.frame}
                          frameMeta={m.activeFrameMeta}
                          size="sm"
                          showBadgeCrest={false}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">{m.displayName}</div>
                          <div className="text-[11px] font-mono-num text-[#C4B5FD] truncate">{m.username}</div>
                        </div>
                      </div>
                      <Shield className="w-4 h-4 text-[#E879F9] shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-center text-xs font-bold text-[#D8B4FE] uppercase tracking-wider flex items-center justify-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  <span>Members ({regularMembers.length})</span>
                </div>
                {regularMembers.length === 0 ? (
                  <p className="text-center text-xs text-[#C4B5FD]/65 py-4">No additional listeners yet</p>
                ) : (
                  regularMembers.map((m) => (
                    <button
                      key={m.userId}
                      type="button"
                      onClick={() => onSelectMember(m)}
                      className="w-full px-3 py-2.5 rounded-2xl bg-[#1D0B4A]/85 border border-white/10 flex items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarWithFrame
                          avatarUrl={m.avatarUrl}
                          displayName={m.displayName}
                          frameId={m.decorations?.frame}
                          frameMeta={m.activeFrameMeta}
                          size="sm"
                          showBadgeCrest={false}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">{m.displayName}</div>
                          <div className="text-[11px] font-mono-num text-[#C4B5FD] truncate">{m.username}</div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-white/40 shrink-0" />
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
