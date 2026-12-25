import React, { useEffect, useState } from 'react';
import { Backpack, Gift, Sparkles, X } from 'lucide-react';
import type { UserGiftInventoryItem, UserProfile } from '../shared/types';
import { DECORATION_CATALOG } from '../shared/decorations';
import { fetchGiftInventoryApi } from '../services/api';

interface RoomMyItemsSheetProps {
  open: boolean;
  user: UserProfile;
  onClose: () => void;
  onOpenStore: () => void;
  onOpenGifts: () => void;
}

export const RoomMyItemsSheet: React.FC<RoomMyItemsSheetProps> = ({
  open,
  user,
  onClose,
  onOpenStore,
  onOpenGifts,
}) => {
  const [inventory, setInventory] = useState<UserGiftInventoryItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetchGiftInventoryApi()
      .then((res) => setInventory(res.items || []))
      .catch(() => setInventory([]))
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  const unlockedSet = new Set(user.unlockedDecorations || []);
  const ownedDecorations = DECORATION_CATALOG.filter((d) => unlockedSet.has(d.id) && d.id !== 'none');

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
            <Backpack className="w-5 h-5 text-[#FDE047]" />
            <div>
              <h3 className="text-base font-bold text-[#FDE047]">My Items</h3>
              <p className="text-[11px] text-[#C4B5FD]">Saved gift bag & unlocked decorations</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close my items"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#E9D5FF] inline-flex items-center gap-1.5">
                <Gift className="w-4 h-4 text-[#FDE047]" />
                Gift Bag ({inventory.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGifts();
                }}
                className="text-[11px] font-bold text-[#FDE047]"
              >
                Open Gifts
              </button>
            </div>

            {loading ? (
              <p className="text-xs text-[#C4B5FD] text-center py-4">Loading gift bag...</p>
            ) : inventory.length === 0 ? (
              <p className="text-xs text-[#9C92B6] bg-[#0D0520] border border-white/10 rounded-xl p-3 text-center">
                Your Gift Bag is empty. Buy gifts to keep them ready to send!
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {inventory.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl bg-[#0D0520] border border-white/10 p-2 text-center space-y-1"
                  >
                    <div className="text-2xl leading-none">{item.emoji}</div>
                    <div className="text-[10px] font-bold text-white truncate">{item.giftName}</div>
                    <div className="text-[10px] font-mono-num text-[#FDE047] font-bold">
                      x{item.quantity}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#E9D5FF] inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-purple-300" />
                Unlocked Decorations ({ownedDecorations.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenStore();
                }}
                className="text-[11px] font-bold text-[#FDE047]"
              >
                Visit Store
              </button>
            </div>

            {ownedDecorations.length === 0 ? (
              <p className="text-xs text-[#9C92B6] bg-[#0D0520] border border-white/10 rounded-xl p-3 text-center">
                No unlocked decorations yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {ownedDecorations.slice(0, 12).map((item) => (
                  <div
                    key={`${item.category}-${item.id}`}
                    className="rounded-xl bg-[#0D0520] border border-white/10 px-3 py-2 flex items-center gap-2"
                  >
                    <span
                      className={`w-7 h-7 rounded-full border border-white/25 bg-gradient-to-br shrink-0 ${item.previewGradient}`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-white truncate">{item.name}</div>
                      <div className="text-[9px] uppercase text-[#9C92B6]">{item.category.replace('_', ' ')}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
