import React from 'react';
import {
  Activity,
  Backpack,
  Crown,
  Eraser,
  MessageCircle,
  Mic,
  Music2,
  Palette,
  ShoppingBag,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import type { RoomMode } from '../shared/types';

interface RoomToolsModalProps {
  open: boolean;
  roomMode: RoomMode;
  canModerate: boolean;
  effectsEnabled: boolean;
  chatVisible?: boolean;
  onClose: () => void;
  onOpenMusic: () => void;
  onOpenStore: () => void;
  onToggleEffects: () => void;
  onToggleChat?: () => void;
  onOpenGallery?: () => void;
  onOpenTheme?: () => void;
  onOpenMyItems: () => void;
  onCleanChat: () => void;
  onOpenActivity: () => void;
  onToggleRoomMode: (nextMode: RoomMode) => void;
}

export const RoomToolsModal: React.FC<RoomToolsModalProps> = ({
  open,
  roomMode,
  canModerate,
  effectsEnabled,
  chatVisible = true,
  onClose,
  onOpenMusic,
  onOpenStore,
  onToggleEffects,
  onToggleChat,
  onOpenGallery,
  onOpenTheme,
  onOpenMyItems,
  onCleanChat,
  onOpenActivity,
  onToggleRoomMode,
}) => {
  if (!open) return null;

  const tools = [
    {
      id: 'music',
      label: 'Music',
      sub: 'Audio & YouTube',
      icon: Music2,
      tone: 'from-fuchsia-600/30 to-purple-700/30 border-fuchsia-400/35 text-fuchsia-200',
      onClick: () => {
        onClose();
        onOpenMusic();
      },
    },
    {
      id: 'store',
      label: 'Store',
      sub: 'Frames & Themes',
      icon: ShoppingBag,
      tone: 'from-amber-500/25 to-yellow-600/20 border-[#D4AF37]/45 text-[#FDE047]',
      onClick: () => {
        onClose();
        onOpenStore();
      },
    },
    {
      id: 'effects',
      label: effectsEnabled ? 'Effect ON' : 'Effect OFF',
      sub: 'Your device only',
      icon: Sparkles,
      tone: effectsEnabled
        ? 'from-emerald-500/25 to-teal-600/20 border-emerald-400/45 text-emerald-200'
        : 'from-slate-600/30 to-slate-800/30 border-white/20 text-slate-300',
      onClick: () => {
        onToggleEffects();
      },
    },
    {
      id: 'items',
      label: 'My Items',
      sub: 'Gift bag & frames',
      icon: Backpack,
      tone: 'from-sky-500/25 to-indigo-600/25 border-sky-400/35 text-sky-200',
      onClick: () => {
        onClose();
        onOpenMyItems();
      },
    },
    {
      id: 'clean',
      label: 'Clean Chat',
      sub: canModerate ? 'Clear for everyone' : 'Clear my view',
      icon: Eraser,
      tone: 'from-rose-500/25 to-pink-600/20 border-rose-400/35 text-rose-200',
      onClick: () => {
        onClose();
        onCleanChat();
      },
    },
    {
      id: 'activity',
      label: 'Activity',
      sub: 'Gifts, PK & logs',
      icon: Activity,
      tone: 'from-violet-500/25 to-purple-700/25 border-violet-400/40 text-violet-200',
      onClick: () => {
        onClose();
        onOpenActivity();
      },
    },
    ...(onOpenGallery
      ? [
          {
            id: 'gallery',
            label: 'Gallery',
            sub: 'VIP & SVIP media',
            icon: Crown,
            tone: 'from-amber-500/30 to-rose-600/20 border-[#F3CF65]/45 text-[#FDE047]',
            onClick: () => {
              onClose();
              onOpenGallery();
            },
          },
        ]
      : []),
    ...(onToggleChat
      ? [
          {
            id: 'chat-toggle',
            label: chatVisible ? 'Chat ON' : 'Chat OFF',
            sub: 'Show or hide feed',
            icon: MessageCircle,
            tone: chatVisible
              ? 'from-emerald-500/25 to-teal-600/20 border-emerald-400/45 text-emerald-200'
              : 'from-slate-600/30 to-slate-800/30 border-white/20 text-slate-300',
            onClick: () => {
              onToggleChat();
            },
          },
        ]
      : []),
    ...(onOpenTheme
      ? [
          {
            id: 'theme',
            label: 'Theme',
            sub: 'Velvet & backdrop',
            icon: Palette,
            tone: 'from-pink-500/25 to-purple-600/25 border-pink-400/40 text-pink-200',
            onClick: () => {
              onClose();
              onOpenTheme();
            },
          },
        ]
      : []),
  ];

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-gradient-to-b from-[#231048] via-[#170933] to-[#100624] border border-[#D4AF37]/40 p-4 space-y-4 text-white shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#FDE047]">Room Tools</h3>
            <p className="text-[11px] text-[#C4B5FD]">Quick controls & utilities</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tools"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {tools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={tool.onClick}
                className={`min-h-[86px] rounded-2xl bg-gradient-to-br border p-2.5 flex flex-col items-center justify-center gap-1.5 text-center active:scale-[0.98] transition-transform ${tool.tone}`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-bold text-white leading-tight">{tool.label}</span>
                <span className="text-[9px] text-white/75 leading-tight">{tool.sub}</span>
              </button>
            );
          })}
        </div>

        {canModerate && (
          <div className="pt-2 border-t border-white/10 space-y-2">
            <div className="text-[11px] font-bold text-[#E9D5FF]">Room Stage Mode</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onToggleRoomMode('voice');
                  onClose();
                }}
                className={`min-h-[44px] rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 ${
                  roomMode === 'voice'
                    ? 'bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#09080D] border-transparent'
                    : 'bg-[#0D0520] text-[#E9D5FF] border-white/15'
                }`}
              >
                <Mic className="w-4 h-4" />
                Voice Room
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleRoomMode('video');
                  onClose();
                }}
                className={`min-h-[44px] rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 ${
                  roomMode === 'video'
                    ? 'bg-gradient-to-r from-rose-500 to-fuchsia-600 text-white border-transparent'
                    : 'bg-[#0D0520] text-[#E9D5FF] border-white/15'
                }`}
              >
                <Tv className="w-4 h-4" />
                Video / Music
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
