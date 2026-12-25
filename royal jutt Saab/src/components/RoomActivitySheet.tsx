import React, { useEffect, useState } from 'react';
import {
  Activity,
  Gift,
  LogOut,
  Settings,
  Swords,
  UserPlus,
  X,
} from 'lucide-react';
import type { RoomActivityItem } from '../shared/types';
import { fetchRoomActivityApi } from '../services/api';

interface RoomActivitySheetProps {
  open: boolean;
  roomId: string;
  onClose: () => void;
}

export const RoomActivitySheet: React.FC<RoomActivitySheetProps> = ({
  open,
  roomId,
  onClose,
}) => {
  const [items, setItems] = useState<RoomActivityItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetchRoomActivityApi(roomId)
      .then((res) => setItems(res.activity || []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [open, roomId]);

  if (!open) return null;

  const iconForKind = (kind: RoomActivityItem['kind']) => {
    if (kind === 'gift') return <Gift className="w-4 h-4 text-[#FDE047]" />;
    if (kind === 'lucky_bag') return <Gift className="w-4 h-4 text-rose-300" />;
    if (kind === 'pk') return <Swords className="w-4 h-4 text-sky-300" />;
    if (kind === 'kick') return <LogOut className="w-4 h-4 text-rose-400" />;
    if (kind === 'settings') return <Settings className="w-4 h-4 text-purple-300" />;
    return <UserPlus className="w-4 h-4 text-emerald-300" />;
  };

  return (
    <div
      className="fixed inset-0 z-[72] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-gradient-to-b from-[#231048] via-[#170933] to-[#100624] border border-[#D4AF37]/40 text-white shadow-2xl max-h-[82dvh] flex flex-col overflow-hidden"
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#FDE047]" />
            <div>
              <h3 className="text-base font-bold text-[#FDE047]">Room Activity</h3>
              <p className="text-[11px] text-[#C4B5FD]">Live gifts, Lucky Bags, PK & moderation log</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close room activity"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-2">
          {loading ? (
            <p className="text-xs text-[#C4B5FD] text-center py-8">Loading room activity...</p>
          ) : items.length === 0 ? (
            <p className="text-xs text-[#C4B5FD] text-center py-8">No recent room activity yet.</p>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="rounded-xl bg-[#0D0520] border border-white/10 px-3 py-2.5 flex items-start gap-2.5"
              >
                <span className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0 mt-0.5">
                  {iconForKind(item.kind)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white leading-snug">{item.summary}</div>
                  <div className="text-[10px] text-[#9C92B6] flex items-center gap-2 mt-0.5">
                    <span>{new Date(item.createdAt).toLocaleString()}</span>
                    {typeof item.coins === 'number' && item.coins > 0 && (
                      <span className="font-mono-num text-[#FDE047] font-bold">
                        {item.coins.toLocaleString()} coins
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
