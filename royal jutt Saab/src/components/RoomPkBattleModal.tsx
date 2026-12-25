import React, { useEffect, useState } from 'react';
import { Crown, Flame, Swords, Timer, X } from 'lucide-react';
import type { RoomMember, RoomPkBattleState } from '../shared/types';
import { endRoomPkApi, startRoomPkApi } from '../services/api';

interface RoomPkBattleBarProps {
  pk: RoomPkBattleState;
  canModerate: boolean;
  onEnd: () => void;
}

export const RoomPkBattleBar: React.FC<RoomPkBattleBarProps> = ({
  pk,
  canModerate,
  onEnd,
}) => {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (pk.status !== 'active') return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [pk.status]);

  const total = Math.max(1, pk.left.score + pk.right.score);
  const leftPct =
    pk.left.score === 0 && pk.right.score === 0
      ? 50
      : Math.max(12, Math.min(88, Math.round((pk.left.score / total) * 100)));
  const remainSec = Math.max(0, Math.ceil((pk.endsAt - now) / 1000));
  const mm = String(Math.floor(remainSec / 60)).padStart(2, '0');
  const ss = String(remainSec % 60).padStart(2, '0');

  const topLeft = Object.values(pk.left.supporters || {}).sort((a, b) => b.coins - a.coins)[0];
  const topRight = Object.values(pk.right.supporters || {}).sort((a, b) => b.coins - a.coins)[0];

  return (
    <div className="rounded-2xl bg-[#12062B]/95 border border-[#D4AF37]/45 p-2.5 space-y-2 shadow-xl">
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="inline-flex items-center gap-1 font-extrabold text-[#FDE047] truncate">
          <Swords className="w-3.5 h-3.5 text-rose-400" />
          {pk.title || 'PK Battle'}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {pk.status === 'active' ? (
            <span className="inline-flex items-center gap-1 font-mono-num font-bold text-rose-300">
              <Timer className="w-3 h-3" />
              {mm}:{ss}
            </span>
          ) : (
            <span className="font-bold text-emerald-300">
              {pk.winnerSide === 'left'
                ? `Winner: ${pk.left.displayName}`
                : pk.winnerSide === 'right'
                  ? `Winner: ${pk.right.displayName}`
                  : 'Draw!'}
            </span>
          )}
          {canModerate && pk.status === 'active' && (
            <button
              type="button"
              onClick={onEnd}
              className="px-2 py-0.5 rounded-md bg-rose-500/30 hover:bg-rose-500/50 text-rose-100 text-[10px] font-bold"
            >
              End
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <img
            src={pk.left.avatarUrl}
            alt={pk.left.displayName}
            referrerPolicy="no-referrer"
            className={`w-7 h-7 rounded-full object-cover border shrink-0 ${
              pk.winnerSide === 'left' ? 'border-[#FDE047]' : 'border-blue-400'
            }`}
          />
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-white truncate flex items-center gap-1">
              {pk.winnerSide === 'left' && <Crown className="w-3 h-3 text-[#FDE047] shrink-0" />}
              {pk.left.displayName}
            </div>
            <div className="text-[10px] font-mono-num text-blue-300 font-bold">
              {pk.left.score.toLocaleString()}
            </div>
          </div>
        </div>

        <span className="text-[10px] font-black text-[#FDE047] px-1">VS</span>

        <div className="flex items-center gap-1.5 min-w-0 text-right">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-white truncate flex items-center justify-end gap-1">
              {pk.right.displayName}
              {pk.winnerSide === 'right' && <Crown className="w-3 h-3 text-[#FDE047] shrink-0" />}
            </div>
            <div className="text-[10px] font-mono-num text-rose-300 font-bold">
              {pk.right.score.toLocaleString()}
            </div>
          </div>
          <img
            src={pk.right.avatarUrl}
            alt={pk.right.displayName}
            referrerPolicy="no-referrer"
            className={`w-7 h-7 rounded-full object-cover border shrink-0 ${
              pk.winnerSide === 'right' ? 'border-[#FDE047]' : 'border-rose-400'
            }`}
          />
        </div>
      </div>

      {/* Tug-of-war bar */}
      <div className="h-3 rounded-full overflow-hidden bg-black/50 flex border border-white/10">
        <div
          className="h-full bg-gradient-to-r from-blue-600 to-sky-400 transition-all duration-300"
          style={{ width: `${leftPct}%` }}
        />
        <div
          className="h-full bg-gradient-to-r from-rose-400 to-pink-600 transition-all duration-300"
          style={{ width: `${100 - leftPct}%` }}
        />
      </div>

      {(topLeft || topRight) && (
        <div className="flex items-center justify-between text-[9px] text-[#C4B5FD] gap-2">
          <span className="truncate">
            {topLeft ? `MVP: ${topLeft.displayName} (${topLeft.coins.toLocaleString()})` : ''}
          </span>
          <span className="truncate text-right">
            {topRight ? `MVP: ${topRight.displayName} (${topRight.coins.toLocaleString()})` : ''}
          </span>
        </div>
      )}
    </div>
  );
};

interface RoomPkBattleModalProps {
  open: boolean;
  roomId: string;
  members: RoomMember[];
  pkBattle: RoomPkBattleState | null;
  canModerate: boolean;
  onClose: () => void;
  onPkUpdated: (pk: RoomPkBattleState | null) => void;
  onNotify: (msg: string) => void;
}

export const RoomPkBattleModal: React.FC<RoomPkBattleModalProps> = ({
  open,
  roomId,
  members,
  pkBattle,
  canModerate,
  onClose,
  onPkUpdated,
  onNotify,
}) => {
  const [leftUserId, setLeftUserId] = useState('');
  const [rightUserId, setRightUserId] = useState('');
  const [title, setTitle] = useState('Royal PK Showdown');
  const [durationSec, setDurationSec] = useState(180);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (members.length >= 1 && !leftUserId) setLeftUserId(members[0].userId);
    if (members.length >= 2 && !rightUserId) setRightUserId(members[1].userId);
  }, [open, members, leftUserId, rightUserId]);

  if (!open) return null;

  const handleStart = async () => {
    if (!leftUserId || !rightUserId || leftUserId === rightUserId) {
      onNotify('Select two different room members for PK Battle.');
      return;
    }
    setBusy(true);
    try {
      const res = await startRoomPkApi(roomId, {
        leftUserId,
        rightUserId,
        durationSec,
        title: title.trim() || 'Royal PK Showdown',
      });
      onPkUpdated(res.pkBattle);
      onNotify('PK Battle started! Gifts sent to either side count live.');
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to start PK Battle.');
    } finally {
      setBusy(false);
    }
  };

  const handleEnd = async () => {
    setBusy(true);
    try {
      const res = await endRoomPkApi(roomId);
      onPkUpdated(res.pkBattle);
      onNotify('PK Battle ended.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to end PK Battle.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[72] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-gradient-to-b from-[#2A103D] via-[#19092C] to-[#0E041C] border border-[#D4AF37]/45 p-4 space-y-4 text-white shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Swords className="w-5 h-5 text-rose-400" />
            <div>
              <h3 className="text-base font-bold text-[#FDE047]">PK Battle</h3>
              <p className="text-[11px] text-[#C4B5FD]">Live gift showdown synced for all members</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PK Battle"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {pkBattle && (
          <RoomPkBattleBar pk={pkBattle} canModerate={canModerate} onEnd={() => void handleEnd()} />
        )}

        {!canModerate ? (
          <p className="text-xs text-[#C4B5FD] text-center py-3">
            Send gifts to either contestant during an active PK Battle to boost their live score!
          </p>
        ) : members.length < 2 ? (
          <p className="text-xs text-amber-200 bg-amber-500/15 border border-amber-400/35 rounded-xl p-3 text-center">
            At least 2 members must be in the room to start a PK Battle.
          </p>
        ) : (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-[#E9D5FF]">Battle Title</span>
              <input
                type="text"
                maxLength={40}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0D0520] border border-white/20 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-blue-300">Blue Side</span>
                <select
                  value={leftUserId}
                  onChange={(e) => setLeftUserId(e.target.value)}
                  className="w-full min-h-[42px] px-2.5 rounded-xl bg-[#0D0520] border border-blue-400/40 text-xs text-white"
                >
                  <option value="">Select member</option>
                  {members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.displayName}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-rose-300">Red Side</span>
                <select
                  value={rightUserId}
                  onChange={(e) => setRightUserId(e.target.value)}
                  className="w-full min-h-[42px] px-2.5 rounded-xl bg-[#0D0520] border border-rose-400/40 text-xs text-white"
                >
                  <option value="">Select member</option>
                  {members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.displayName}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-[#E9D5FF]">Duration</span>
              <div className="grid grid-cols-3 gap-2">
                {[60, 180, 300].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setDurationSec(sec)}
                    className={`min-h-[40px] rounded-xl text-xs font-bold border ${
                      durationSec === sec
                        ? 'bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D] border-transparent'
                        : 'bg-[#0D0520] text-[#E9D5FF] border-white/15'
                    }`}
                  >
                    {sec / 60} min
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStart()}
              className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-blue-600 via-purple-600 to-rose-600 text-sm font-extrabold text-white inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Flame className="w-4 h-4 text-[#FDE047]" />
              {busy ? 'Starting...' : pkBattle?.status === 'active' ? 'Restart PK Battle' : 'Start PK Battle'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
