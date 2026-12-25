import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Coins,
  Home,
  Inbox,
  Megaphone,
  MessageSquare,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  clearPersistedSession,
  fetchRooms,
  fetchSession,
  fetchSocialSummaryApi,
  lookupRoomApi,
  recordRoomVisitApi,
  verifyRoomPasscode,
} from './services/api';
import { wsClient } from './services/wsClient';
import {
  emitWinBanner,
  subscribeWinBanner,
  type WinBannerEvent,
} from './services/winTicker';
import {
  AVATAR_OPTIONS,
  MUSIC_TRACKS,
  isFullScreenGift,
  type GiftCelebrationPayload,
  type GlobalAnnouncementRecord,
  type RoomChatPermission,
  type RoomEntryEffectPayload,
  type RoomGameState,
  type RoomLuckyBagState,
  type RoomMember,
  type RoomMessage,
  type RoomMicPermission,
  type RoomMode,
  type RoomMusicState,
  type RoomPkBattleState,
  type RoomSummary,
  type RoomThemeId,
  type SocialSummary,
  type UserProfile,
} from './shared/types';
import { GAME_CATALOG } from './shared/gameCatalog';
import { AuthModal } from './components/AuthModal';
import { CreateRoomModal } from './components/CreateRoomModal';
import { VoiceRoomView, type VoiceRoomControls } from './components/VoiceRoomView';
import { MinimizedRoomWidget } from './components/MinimizedRoomWidget';
import { RankingsView } from './components/RankingsView';
import { ProfileWalletView } from './components/ProfileWalletView';
import { ControlPanelView } from './components/ControlPanelView';
import { SoloGameRunner } from './components/games/SoloGameRunner';
import { GameArtworkThumb } from './components/games/GameArtworkThumb';
import { RoomLobbyView } from './components/RoomLobbyView';
import { MomentsView } from './components/MomentsView';
import { MessagesView } from './components/MessagesView';
import { MeHubView } from './components/MeHubView';
import { FamilyHubView } from './components/FamilyHubView';
import { BondsHubView } from './components/BondsHubView';
import { HostCenterView } from './components/HostCenterView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

type NavTab = 'lounges' | 'moments' | 'messages' | 'games' | 'rankings' | 'family' | 'bonds' | 'host_center' | 'control' | 'profile' | 'profile_edit' | 'wallet';

const EMPTY_SOCIAL: SocialSummary = {
  visitorsCount: 0,
  followingCount: 0,
  followersCount: 0,
  unreadMessagesCount: 0,
  followingIds: [],
  visitedRoomIds: [],
};

const CREST_IMG = '/src/assets/images/royal_jutt_crest_1797175834249.jpg';

const DEFAULT_MUSIC: RoomMusicState = {
  trackId: MUSIC_TRACKS[0].id,
  customTitle: null,
  customUrl: null,
  youtubeVideoId: null,
  isPlaying: false,
  positionSec: 0,
  updatedAt: Date.now(),
  controllerName: 'ROYAL JUTT',
};

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);

  const [navTab, setNavTab] = useState<NavTab>(() => {
    if (typeof window === 'undefined') return 'lounges';
    const tab = new URLSearchParams(window.location.search).get('tab');
    if (tab === 'games' || tab === 'rankings' || tab === 'family' || tab === 'bonds' || tab === 'lounges' || tab === 'moments' || tab === 'messages' || tab === 'wallet') return tab;
    return 'lounges';
  });
  const [bondsInitialTab, setBondsInitialTab] = useState<'cp' | 'brother' | 'sister'>('cp');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [social, setSocial] = useState<SocialSummary>(EMPTY_SOCIAL);
  const [gameSearch, setGameSearch] = useState('');
  const [activeSoloGameId, setActiveSoloGameId] = useState<string | null>(null);

  const [showAuthModal, setShowAuthModal] = useState<'login' | 'register' | null>(null);
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const [passcodeRoom, setPasscodeRoom] = useState<RoomSummary | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeError, setPasscodeError] = useState<string | null>(null);

  // Active room state
  const [activeRoom, setActiveRoom] = useState<RoomSummary | null>(null);
  const [isRoomMinimized, setIsRoomMinimized] = useState(false);
  const [roomSpeakerMuted, setRoomSpeakerMuted] = useState(false);
  const [roomMembers, setRoomMembers] = useState<RoomMember[]>([]);
  const [roomMusic, setRoomMusic] = useState<RoomMusicState>(DEFAULT_MUSIC);
  const [roomMessages, setRoomMessages] = useState<RoomMessage[]>([]);
  const [roomGame, setRoomGame] = useState<RoomGameState>({ type: 'none' });
  const [roomStageLocked, setRoomStageLocked] = useState(false);
  const [roomLockedSeats, setRoomLockedSeats] = useState<number[]>([]);
  const [roomTheme, setRoomTheme] = useState<RoomThemeId>('velvet_magenta');
  const [roomLuckyBags, setRoomLuckyBags] = useState<RoomLuckyBagState[]>([]);
  const [roomPkBattle, setRoomPkBattle] = useState<RoomPkBattleState | null>(null);
  const [entryEffect, setEntryEffect] = useState<RoomEntryEffectPayload | null>(null);
  const [celebration, setCelebration] = useState<GiftCelebrationPayload | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState<GlobalAnnouncementRecord | null>(null);
  const [winTicker, setWinTicker] = useState<WinBannerEvent | null>(null);
  const winTickerQueueRef = useRef<WinBannerEvent[]>([]);
  const winTickerTimerRef = useRef<number | null>(null);
  const [liveDmBanner, setLiveDmBanner] = useState<{
    peerId: string;
    senderName: string;
    avatarUrl?: string;
    preview: string;
  } | null>(null);
  const [openInboxPeerId, setOpenInboxPeerId] = useState<string | null>(null);
  const [inActiveDirectChat, setInActiveDirectChat] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const voiceRoomControlsRef = useRef<VoiceRoomControls | null>(null);
  const userRef = useRef<UserProfile | null>(null);
  const navTabRef = useRef<NavTab>('lounges');
  const [navHistory, setNavHistory] = useState<NavTab[]>([]);
  const isGoingBackRef = useRef(false);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    const isTextField = (el: EventTarget | null): el is HTMLElement => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      if (tag === 'TEXTAREA') return true;
      if (tag === 'INPUT') {
        const type = (el as HTMLInputElement).type?.toLowerCase() || 'text';
        return !['checkbox', 'radio', 'file', 'button', 'submit', 'reset', 'range', 'color', 'hidden'].includes(type);
      }
      return el.isContentEditable;
    };

    const scrollActiveIntoView = (el: HTMLElement | null) => {
      if (!el || !document.contains(el)) return;
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      } catch {
        el.scrollIntoView(true);
      }
    };

    let blurTimer: number | null = null;
    let scrollTimerA: number | null = null;
    let scrollTimerB: number | null = null;

    const handleFocusIn = (e: FocusEvent) => {
      if (!isTextField(e.target)) return;
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
      setIsKeyboardOpen(true);
      const targetEl = e.target;
      if (scrollTimerA !== null) window.clearTimeout(scrollTimerA);
      if (scrollTimerB !== null) window.clearTimeout(scrollTimerB);
      scrollTimerA = window.setTimeout(() => scrollActiveIntoView(targetEl), 90);
      scrollTimerB = window.setTimeout(() => scrollActiveIntoView(targetEl), 300);
    };

    const handleFocusOut = () => {
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        if (!isTextField(document.activeElement)) {
          setIsKeyboardOpen(false);
        }
      }, 140);
    };

    const vv = window.visualViewport;
    let maxHeight = window.innerHeight;
    const handleViewportResize = () => {
      if (!vv) return;
      if (vv.height > maxHeight) maxHeight = vv.height;
      const shrunk = maxHeight - vv.height > 140;
      if (shrunk) {
        setIsKeyboardOpen(true);
        if (isTextField(document.activeElement)) {
          const active = document.activeElement;
          window.setTimeout(() => scrollActiveIntoView(active), 60);
        }
      } else if (!isTextField(document.activeElement)) {
        setIsKeyboardOpen(false);
      }
    };

    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    vv?.addEventListener('resize', handleViewportResize);
    return () => {
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      if (scrollTimerA !== null) window.clearTimeout(scrollTimerA);
      if (scrollTimerB !== null) window.clearTimeout(scrollTimerB);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      vv?.removeEventListener('resize', handleViewportResize);
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('keyboard-open', isKeyboardOpen);
    return () => {
      document.documentElement.classList.remove('keyboard-open');
    };
  }, [isKeyboardOpen]);

  useEffect(() => {
    const prev = navTabRef.current;
    if (prev !== navTab) {
      if (!isGoingBackRef.current) {
        setNavHistory((h) => [...h.slice(-14), prev]);
      } else {
        isGoingBackRef.current = false;
      }
    }
    navTabRef.current = navTab;
    if (navTab !== 'messages') {
      setInActiveDirectChat(false);
    }
  }, [navTab]);

  const canTopGoBack = Boolean(activeSoloGameId) || navTab !== 'lounges' || navHistory.length > 0;

  const handleTopBack = useCallback(() => {
    if (activeRoom && !isRoomMinimized) {
      setIsRoomMinimized(true);
      return;
    }
    if (activeSoloGameId && navTabRef.current === 'games') {
      setActiveSoloGameId(null);
      return;
    }
    if (navHistory.length > 0) {
      const target = navHistory[navHistory.length - 1];
      isGoingBackRef.current = true;
      setNavHistory((h) => h.slice(0, -1));
      setNavTab(target);
      return;
    }
    if (navTabRef.current !== 'lounges') {
      setNavTab('lounges');
    }
  }, [activeRoom, isRoomMinimized, activeSoloGameId, navHistory]);

  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3600);
  }, []);

  const localRoomListenersRef = useRef<Set<(data: Record<string, unknown>) => void>>(new Set());

  const emitLocalRoomEvent = useCallback((event: Record<string, unknown>) => {
    localRoomListenersRef.current.forEach((listener) => {
      try {
        listener(event);
      } catch {
        // ignore listener errors
      }
    });
  }, []);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    if (!activeRoom || !user) return;
    wsClient.send(payload);
  }, [activeRoom, user]);

  const subscribeWs = useCallback((fn: (data: Record<string, unknown>) => void) => {
    localRoomListenersRef.current.add(fn);
    const unsubWs = wsClient.subscribe(fn);
    return () => {
      localRoomListenersRef.current.delete(fn);
      unsubWs();
    };
  }, []);

  const lastRoomsLoadRef = useRef(0);
  const loadRooms = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - lastRoomsLoadRef.current < 120_000) return;
    lastRoomsLoadRef.current = now;
    try {
      const list = await fetchRooms();
      setRooms(list);
      setRoomsError(null);
    } catch (err) {
      lastRoomsLoadRef.current = 0;
      setRoomsError(err instanceof Error ? err.message : 'Unable to load rooms from server.');
    }
  }, []);

  const loadSocial = useCallback(async () => {
    try {
      const s = await fetchSocialSummaryApi();
      setSocial(s);
    } catch {
      // ignore if signed out or transient error
    }
  }, []);

  // Restore persistent session from D1/SQLite cookie + localStorage token & load initial rooms
  useEffect(() => {
    loadRooms();
    let cancelled = false;

    fetchSession()
      .then((res) => {
        if (cancelled) return;
        if (res?.user && res?.token) {
          setUser(res.user);
          wsClient.connect(res.token);
        }
      })
      .finally(() => {
        if (!cancelled) setSessionChecked(true);
      });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navTabRef.current === 'lounges' && !activeRoom) {
        void loadRooms(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loadRooms]);

  useEffect(() => {
    if (user?.id) {
      loadRooms();
      loadSocial();
    } else {
      setSocial(EMPTY_SOCIAL);
    }
  }, [user?.id, navTab, loadRooms, loadSocial]);

  // Subscribe to WebSocket room & profile events
  useEffect(() => {
    const unsub = subscribeWs((data) => {
      if (data.type === 'room:state') {
        setRoomMembers((data.members as RoomMember[]) || []);
        if (data.music) setRoomMusic(data.music as RoomMusicState);
        setRoomMessages((data.messages as RoomMessage[]) || []);
        if (data.game) setRoomGame(data.game as RoomGameState);
        setRoomStageLocked(Boolean(data.stageLocked));
        setRoomLockedSeats(Array.isArray(data.lockedSeats) ? (data.lockedSeats as number[]) : []);
        if (Array.isArray(data.luckyBags)) {
          setRoomLuckyBags(data.luckyBags as RoomLuckyBagState[]);
        }
        if (data.pkBattle === null || (typeof data.pkBattle === 'object' && data.pkBattle !== null)) {
          setRoomPkBattle((data.pkBattle as RoomPkBattleState | null) ?? null);
        }
        if (typeof data.roomTheme === 'string') {
          setRoomTheme(data.roomTheme as RoomThemeId);
        }
        setActiveRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            themeId: typeof data.roomTheme === 'string' ? (data.roomTheme as RoomThemeId) : prev.themeId,
            maxSeats: typeof data.maxSeats === 'number' ? data.maxSeats : prev.maxSeats,
            name: typeof data.roomName === 'string' ? data.roomName : prev.name,
            roomNumber: typeof data.roomNumber === 'string' ? data.roomNumber : prev.roomNumber,
            topic: typeof data.roomTopic === 'string' ? data.roomTopic : prev.topic,
            announcement: typeof data.announcement === 'string' ? data.announcement : prev.announcement,
            roomMode:
              data.roomMode === 'video' || data.roomMode === 'voice'
                ? (data.roomMode as RoomMode)
                : prev.roomMode,
            chatPermission:
              data.chatPermission === 'all' ||
              data.chatPermission === 'members' ||
              data.chatPermission === 'seated' ||
              data.chatPermission === 'admins'
                ? (data.chatPermission as RoomChatPermission)
                : prev.chatPermission,
            micPermission:
              data.micPermission === 'all' ||
              data.micPermission === 'members' ||
              data.micPermission === 'admins'
                ? (data.micPermission as RoomMicPermission)
                : prev.micPermission,
            superMicEnabled:
              typeof data.superMicEnabled === 'boolean' ? data.superMicEnabled : prev.superMicEnabled,
            roomAdminIds: Array.isArray(data.roomAdminIds)
              ? (data.roomAdminIds as string[])
              : prev.roomAdminIds,
            blacklistIds: Array.isArray(data.blacklistIds)
              ? (data.blacklistIds as string[])
              : prev.blacklistIds,
            coverUrl:
              data.coverUrl === null || typeof data.coverUrl === 'string'
                ? (data.coverUrl as string | null)
                : prev.coverUrl,
            customBgUrl:
              data.customBgUrl === null || typeof data.customBgUrl === 'string'
                ? (data.customBgUrl as string | null)
                : prev.customBgUrl,
          };
        });
      } else if (data.type === 'chat:message' && data.message) {
        const incoming = data.message as RoomMessage;
        setRoomMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev;
          return [...prev, incoming].slice(-60);
        });
      } else if (data.type === 'room:chat-cleared') {
        const sysMsg = data.message as RoomMessage | undefined;
        setRoomMessages(sysMsg ? [sysMsg] : []);
      } else if (data.type === 'music:state' && data.music) {
        setRoomMusic(data.music as RoomMusicState);
      } else if (data.type === 'room:lucky-bag-update' && Array.isArray(data.luckyBags)) {
        setRoomLuckyBags(data.luckyBags as RoomLuckyBagState[]);
      } else if (data.type === 'room:pk-update') {
        setRoomPkBattle((data.pkBattle as RoomPkBattleState | null) ?? null);
      } else if (data.type === 'room:entry-effect' && typeof data.userId === 'string') {
        const payload = data as unknown as RoomEntryEffectPayload;
        setEntryEffect(payload);
        setTimeout(() => {
          setEntryEffect((curr) => (curr === payload ? null : curr));
        }, 4500);
      } else if (data.type === 'room:kicked') {
        setActiveRoom(null);
        setIsRoomMinimized(false);
        setRoomSpeakerMuted(false);
        setRoomMembers([]);
        setRoomStageLocked(false);
        setRoomLockedSeats([]);
        setRoomTheme('velvet_magenta');
        setRoomLuckyBags([]);
        setRoomPkBattle(null);
        setEntryEffect(null);
        notify(typeof data.reason === 'string' ? data.reason : 'Removed from room.');
        loadRooms();
      } else if (data.type === 'voice:speaking' && typeof data.userId === 'string') {
        setRoomMembers((prev) =>
          prev.map((m) => (m.userId === data.userId ? { ...m, isSpeaking: Boolean(data.isSpeaking) } : m))
        );
      } else if (data.type === 'user:profile' && data.user) {
        setUser(data.user as UserProfile);
      } else if (data.type === 'dm:received' && data.message) {
        const msg = data.message as { senderId?: string; text?: string; messageType?: string };
        const sender = data.sender as { displayName?: string; avatarUrl?: string } | undefined;
        const me = userRef.current;
        if (me && msg.senderId && msg.senderId !== me.id && navTabRef.current !== 'messages') {
          setSocial((prev) => ({
            ...prev,
            unreadMessagesCount: prev.unreadMessagesCount + 1,
          }));
          const preview =
            msg.messageType === 'image'
              ? '📷 Sent a photo'
              : msg.messageType === 'video'
                ? '🎬 Sent a video'
                : msg.messageType === 'voice'
                  ? '🎤 Sent a voice message'
                  : msg.messageType === 'sticker'
                    ? `✨ ${msg.text || 'Sent a sticker'}`
                    : (msg.text || 'New message').slice(0, 70);
          const banner = {
            peerId: msg.senderId,
            senderName: sender?.displayName || 'New message',
            avatarUrl: sender?.avatarUrl,
            preview,
          };
          setLiveDmBanner(banner);
          window.setTimeout(() => {
            setLiveDmBanner((curr) => (curr === banner ? null : curr));
          }, 6000);
        }
      } else if (data.type === 'announcement:new' && data.announcement) {
        const ann = data.announcement as GlobalAnnouncementRecord;
        const me = userRef.current;
        if (!me || ann.senderId !== me.id) {
          setSocial((prev) => ({
            ...prev,
            unreadMessagesCount: prev.unreadMessagesCount + 1,
          }));
        }
        setLiveAnnouncement(ann);
        window.setTimeout(() => {
          setLiveAnnouncement((curr) => (curr?.id === ann.id ? null : curr));
        }, 9000);
      } else if (data.type === 'gift:celebrate') {
        const gift = data.gift as GiftCelebrationPayload['gift'];
        if (!isFullScreenGift(gift)) {
          return;
        }
        const cel: GiftCelebrationPayload = {
          eventId: typeof data.eventId === 'string' ? data.eventId : `${Date.now()}`,
          senderId: typeof data.senderId === 'string' ? data.senderId : undefined,
          senderName: String(data.senderName || ''),
          receiverId: typeof data.receiverId === 'string' ? data.receiverId : undefined,
          receiverName: String(data.receiverName || ''),
          quantity: typeof data.quantity === 'number' ? data.quantity : 1,
          totalCost: typeof data.totalCost === 'number' ? data.totalCost : gift?.cost,
          gift,
          luckyMultiplier: typeof data.luckyMultiplier === 'number' ? data.luckyMultiplier : null,
          luckyBonusCoins: typeof data.luckyBonusCoins === 'number' ? data.luckyBonusCoins : null,
        };
        setCelebration(cel);
        // Video gifts dismiss cleanly after 1 full playback; keep a safe fallback timer.
        const durationMs = isFullScreenGift(gift) ? 60000 : 7500;
        setTimeout(() => {
          setCelebration((curr) => (curr === cel ? null : curr));
        }, durationMs);
      } else if (data.type === 'game:win-banner' && typeof data.winnerName === 'string') {
        const gameId = typeof data.gameId === 'string' ? data.gameId : 'game';
        const roundKey = typeof data.roundId === 'string' && data.roundId ? data.roundId : `${Date.now()}`;
        emitWinBanner({
          id: `${gameId}:${roundKey}`,
          gameId,
          gameName: typeof data.gameName === 'string' ? data.gameName : 'ARENA',
          winnerName: data.winnerName,
          winnerAvatar:
            typeof data.winnerAvatar === 'string' && data.winnerAvatar.trim() !== ''
              ? data.winnerAvatar
              : AVATAR_OPTIONS[0].url,
          payout: Number(data.payout || 0),
          winners: Array.isArray(data.winners)
            ? (data.winners as Array<{ displayName?: string; avatarUrl?: string; payout?: number }>)
                .filter((w) => w && typeof w.displayName === 'string' && Number(w.payout) > 0)
                .map((w) => ({
                  displayName: String(w.displayName),
                  avatarUrl: w.avatarUrl,
                  payout: Number(w.payout),
                }))
            : undefined,
        });
      } else if (data.type === 'error' && typeof data.message === 'string') {
        notify(data.message);
      }
    });
    return unsub;
  }, [notify, loadRooms, subscribeWs]);

  useEffect(() => {
    const startNextTicker = () => {
      const next = winTickerQueueRef.current.shift() ?? null;
      setWinTicker(next);
      if (winTickerTimerRef.current) {
        window.clearTimeout(winTickerTimerRef.current);
        winTickerTimerRef.current = null;
      }
      if (next) {
        winTickerTimerRef.current = window.setTimeout(() => {
          winTickerTimerRef.current = null;
          startNextTicker();
        }, 7200);
      }
    };

    const unsub = subscribeWinBanner((ev) => {
      if (winTickerTimerRef.current !== null) {
        if (winTickerQueueRef.current.length < 6) {
          winTickerQueueRef.current.push(ev);
        }
        return;
      }
      setWinTicker(ev);
      winTickerTimerRef.current = window.setTimeout(() => {
        winTickerTimerRef.current = null;
        startNextTicker();
      }, 7200);
    });

    return () => {
      unsub();
      if (winTickerTimerRef.current) {
        window.clearTimeout(winTickerTimerRef.current);
        winTickerTimerRef.current = null;
      }
    };
  }, []);

  const enterRoom = useCallback(
    async (room: RoomSummary, autoGame?: { gameType: 'ludo' | 'tictactoe' | 'dice'; mode?: '3x3' | '5x5' }) => {
      if (activeRoom && activeRoom.id === room.id) {
        setIsRoomMinimized(false);
        if (autoGame) {
          sendWs({ type: 'game:select', gameType: autoGame.gameType, mode: autoGame.mode });
        }
        return;
      }
      try {
        if (activeRoom && activeRoom.id !== room.id) wsClient.leaveRoom();
        wsClient.joinRoom(room.id);
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Unable to join the room.');
        return;
      }
      setActiveRoom(room);
      setRoomTheme(room.themeId || 'velvet_magenta');
      setEntryEffect(null);
      setIsRoomMinimized(false);
      setRoomSpeakerMuted(false);
      setRoomMembers([]);
      setRoomMessages([]);
      setRoomGame({ type: 'none' });
      setRoomStageLocked(false);
      setRoomLockedSeats([]);
      recordRoomVisitApi(room.id).then(() => loadSocial()).catch(() => {});
      if (autoGame) {
        setTimeout(() => {
          sendWs({ type: 'game:select', gameType: autoGame.gameType, mode: autoGame.mode });
        }, 300);
      }
    },
    [activeRoom, loadSocial, user, sendWs, notify]
  );

  const handleRoomClick = (room: RoomSummary, autoGame?: { gameType: 'ludo' | 'tictactoe' | 'dice'; mode?: '3x3' | '5x5' }) => {
    if (!user) {
      setPendingAction(() => () => handleRoomClick(room, autoGame));
      setShowAuthModal('login');
      return;
    }
    if (activeRoom && activeRoom.id === room.id) {
      enterRoom(room, autoGame);
      return;
    }
    if (room.isPrivate) {
      setPasscodeRoom(room);
      setPasscodeInput('');
      setPasscodeError(null);
      return;
    }
    enterRoom(room, autoGame);
  };

  const handleVerifyPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcodeRoom) return;
    setPasscodeError(null);
    try {
      const ok = await verifyRoomPasscode(passcodeRoom.id, passcodeInput);
      if (ok) {
        const target = passcodeRoom;
        setPasscodeRoom(null);
        enterRoom(target);
      }
    } catch (err) {
      setPasscodeError(err instanceof Error ? err.message : 'Incorrect passcode');
    }
  };

  const deepLinkHandledRef = useRef(false);
  useEffect(() => {
    if (deepLinkHandledRef.current || !sessionChecked) return;
    if (typeof window === 'undefined') return;
    const roomParam = new URLSearchParams(window.location.search).get('room')?.trim();
    if (!roomParam) return;
    deepLinkHandledRef.current = true;
    lookupRoomApi(roomParam)
      .then((res) => {
        if (!res?.room) {
          notify('Shared room was not found.');
          return;
        }
        const target = res.room;
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('room');
        window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
        if (!userRef.current) {
          setPendingAction(() => () => handleRoomClick(target));
          setShowAuthModal('login');
          notify(`Sign in to join "${target.name}".`);
        } else if (target.isPrivate) {
          setPasscodeRoom(target);
          setPasscodeInput('');
          setPasscodeError(null);
        } else {
          enterRoom(target);
        }
      })
      .catch(() => {
        notify('Shared room link is unavailable or expired.');
      });
  }, [sessionChecked]);

  const handleLeaveRoom = () => {
    if (activeRoom) {
      wsClient.leaveRoom();
    }
    setActiveRoom(null);
    setIsRoomMinimized(false);
    setRoomSpeakerMuted(false);
    setRoomLuckyBags([]);
    setRoomPkBattle(null);
    setEntryEffect(null);
    setRoomTheme('velvet_magenta');
    loadRooms(true);
  };

  const handleLaunchQuickGame = (gameType: 'ludo' | 'tictactoe' | 'dice', mode?: '3x3' | '5x5') => {
    if (activeRoom) {
      enterRoom(activeRoom, { gameType, mode });
      return;
    }
    const targetRoom = rooms.find((r) => !r.isPrivate && r.category === 'Gaming') || rooms.find((r) => !r.isPrivate);
    if (!targetRoom) {
      setShowCreateRoom(true);
      return;
    }
    handleRoomClick(targetRoom, { gameType, mode });
  };

  const isFullBleedPurpleTab =
    navTab === 'lounges' ||
    navTab === 'moments' ||
    navTab === 'messages' ||
    navTab === 'family' ||
    navTab === 'bonds' ||
    navTab === 'host_center' ||
    navTab === 'profile';

  return (
    <div className={`w-full min-w-0 max-w-full ${activeRoom && !isRoomMinimized ? 'h-[100dvh] overflow-hidden' : 'min-h-dvh'} bg-[#0B0417] text-[#F7F3EB] flex flex-col`}>
      {/* Top App Bar (hidden while inside an active full-screen room so chat & controls have full viewport height) */}
      {(!activeRoom || isRoomMinimized) && (
      <header className="sticky top-0 z-30 bg-[#1B0838]/95 backdrop-blur-md border-b border-[#A855F7]/25 pt-safe shrink-0">
        <div
          className={`max-w-7xl mx-auto px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-6 ${
            activeRoom && !isRoomMinimized ? 'h-11 sm:h-12' : 'h-14 sm:h-16'
          }`}
        >
          {/* Zone 1: Back Arrow + Single-line Brand Wordmark */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleTopBack}
              disabled={!canTopGoBack}
              aria-label="Go back"
              title="Back"
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center shrink-0 transition-all ${
                canTopGoBack
                  ? 'bg-white/10 hover:bg-white/20 border-[#F3CF65]/50 text-[#F3CF65] active:scale-95'
                  : 'bg-white/5 border-white/10 text-white/30 cursor-default'
              }`}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeRoom && !isRoomMinimized) setIsRoomMinimized(true);
                setNavTab('lounges');
              }}
              className="flex items-center gap-2 whitespace-nowrap shrink-0 text-left"
            >
              <img
                src={CREST_IMG}
                alt="ROYAL JUTT Crest"
                referrerPolicy="no-referrer"
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg object-cover border border-[#D4AF37]/50"
              />
              <span
                className={`font-display font-bold tracking-wider text-[#F3CF65] ${
                  activeRoom && !isRoomMinimized ? 'text-sm sm:text-base' : 'text-base sm:text-xl'
                }`}
              >
                ROYAL JUTT
              </span>
            </button>
          </div>

          {/* Zone 2: Desktop App Screen Switcher */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {[
              { id: 'lounges', label: 'Room' },
              { id: 'moments', label: 'Moment' },
              { id: 'messages', label: 'Inbox', badge: social.unreadMessagesCount },
              { id: 'games', label: 'Games' },
              { id: 'rankings', label: 'Ranks' },
              { id: 'family', label: 'Family' },
              { id: 'control', label: 'Control' },
              { id: 'profile', label: 'Me' },
            ].map((item) => {
              const active =
                (!activeRoom || isRoomMinimized) &&
                (navTab === item.id || (item.id === 'profile' && (navTab === 'wallet' || navTab === 'host_center')));
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (activeRoom && !isRoomMinimized) setIsRoomMinimized(true);
                    if ((item.id === 'profile' || item.id === 'control' || item.id === 'messages') && !user) {
                      setPendingAction(() => () => setNavTab(item.id as NavTab));
                      setShowAuthModal('login');
                      return;
                    }
                    setNavTab(item.id as NavTab);
                  }}
                  className={`relative whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors flex items-center gap-1.5 ${
                    active
                      ? 'border-[#D4AF37] text-[#F3CF65]'
                      : 'border-transparent text-[#D6CEE8] hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#FB7185] text-[10px] font-bold text-white inline-flex items-center justify-center tabular-nums">
                      {Math.min(99, item.badge)}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Install + primary action */}
          <div className="shrink-0 flex items-center gap-1.5 sm:gap-2">
            {(!activeRoom || isRoomMinimized) && <PWAInstallButton />}
            {user ? (
              <button
                type="button"
                onClick={() => {
                  if (activeRoom && !isRoomMinimized) setIsRoomMinimized(true);
                  setNavTab('profile');
                }}
                className={`${
                  activeRoom && !isRoomMinimized ? 'min-h-[34px] px-2.5 py-1' : 'min-h-[44px] px-3.5 py-1.5'
                } rounded-xl bg-[#161224] border border-[#D4AF37]/30 hover:border-[#D4AF37] flex items-center gap-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors`}
              >
                <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#F3CF65]" />
                <span className="font-mono-num text-[#F3CF65]">{user.coins.toLocaleString()}</span>
                <span className="hidden sm:inline text-[#D6CEE8] max-w-[96px] truncate">{user.displayName}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal('login')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
              >
                {sessionChecked ? 'Sign In' : 'Loading...'}
              </button>
            )}
          </div>
        </div>
      </header>
      )}

      {/* Main Content */}
      <main
        className={`flex-1 min-h-0 ${
          activeRoom && !isRoomMinimized
            ? 'flex flex-col overflow-hidden'
            : `${isFullBleedPurpleTab ? '' : 'pt-4 sm:pt-6'}${isKeyboardOpen ? ' pb-[45vh]' : ''}`
        }`}
      >
        {/* Keep VoiceRoomView mounted whenever activeRoom exists so WebRTC audio, mic & music survive minimizing and page switches */}
        {activeRoom && user && (
          <div
            aria-hidden={isRoomMinimized}
            className={
              isRoomMinimized
                ? 'fixed -left-[9999px] top-0 w-px h-px overflow-hidden opacity-0 pointer-events-none'
                : 'flex-1 min-h-0 flex flex-col overflow-hidden'
            }
          >
            <VoiceRoomView
              room={activeRoom}
              user={user}
              members={roomMembers}
              music={roomMusic}
              messages={roomMessages}
              game={roomGame}
              stageLocked={roomStageLocked}
              lockedSeats={roomLockedSeats}
              roomTheme={roomTheme}
              luckyBags={roomLuckyBags}
              onLuckyBagsUpdated={setRoomLuckyBags}
              pkBattle={roomPkBattle}
              onPkUpdated={setRoomPkBattle}
              entryEffect={entryEffect}
              onDismissEntryEffect={() => setEntryEffect(null)}
              celebration={celebration}
              onDismissCelebration={() => setCelebration(null)}
              sendWs={sendWs}
              onWsEventSubscribe={subscribeWs}
              onUserUpdated={setUser}
              onMinimizeRoom={() => setIsRoomMinimized(true)}
              onLeaveRoom={handleLeaveRoom}
              onOpenPersonalWardrobe={() => {
                setIsRoomMinimized(true);
                setNavTab('profile');
              }}
              onOpenInbox={() => {
                setIsRoomMinimized(true);
                setNavTab('messages');
              }}
              onNotify={notify}
              speakerMuted={roomSpeakerMuted}
              onToggleSpeakerMute={() => setRoomSpeakerMuted((m) => !m)}
              controlsRef={voiceRoomControlsRef}
            />
          </div>
        )}

        {(!activeRoom || isRoomMinimized) && (
          navTab === 'moments' ? (
            <MomentsView
              user={user}
              onRequireAuth={(fn) => {
                if (fn) setPendingAction(() => fn);
                setShowAuthModal('login');
              }}
              onNotify={notify}
            />
          ) : navTab === 'messages' ? (
            <MessagesView
              user={user}
              openPeerId={openInboxPeerId}
              onPeerOpened={() => setOpenInboxPeerId(null)}
              onThreadActiveChange={setInActiveDirectChat}
              onRequireAuth={(fn) => {
                if (fn) setPendingAction(() => fn);
                setShowAuthModal('login');
              }}
              onUnreadChanged={(cnt) =>
                setSocial((prev) =>
                  prev.unreadMessagesCount === cnt
                    ? prev
                    : { ...prev, unreadMessagesCount: cnt }
                )
              }
              onNotify={notify}
            />
          ) : navTab === 'rankings' ? (
            <RankingsView onOpenFamilies={() => setNavTab('family')} />
          ) : navTab === 'family' ? (
            <FamilyHubView
              user={user}
              onRequireAuth={(fn) => {
                if (fn) setPendingAction(() => fn);
                setShowAuthModal('login');
              }}
              onBack={() => setNavTab('lounges')}
              onNotify={notify}
            />
          ) : navTab === 'bonds' && user ? (
            <BondsHubView
              user={user}
              initialTab={bondsInitialTab}
              onUserUpdated={setUser}
              onBack={() => setNavTab('profile')}
              onNotify={notify}
            />
          ) : navTab === 'host_center' && user ? (
            <HostCenterView
              user={user}
              onUserUpdated={setUser}
              onOpenCreateRoom={() => setShowCreateRoom(true)}
              onBack={() => setNavTab('profile')}
              onNotify={notify}
            />
          ) : navTab === 'control' && user ? (
            <ControlPanelView
              user={user}
              onUserUpdated={setUser}
              onJoinRoom={(r) => handleRoomClick(r)}
              onRoomsChanged={() => void loadRooms(true)}
              onNotify={notify}
            />
          ) : navTab === 'profile' && user ? (
            <MeHubView
              user={user}
              social={social}
              onUserUpdated={setUser}
              onOpenProfile={() => setNavTab('profile_edit')}
              onOpenWallet={() => setNavTab('wallet')}
              onOpenGames={() => setNavTab('games')}
              onOpenRankings={() => setNavTab('rankings')}
              onOpenFamily={() => setNavTab('family')}
              onOpenBonds={(tab) => {
                setBondsInitialTab(tab);
                setNavTab('bonds');
              }}
              onOpenControl={() => setNavTab('control')}
              onOpenHostCenter={() => setNavTab('host_center')}
              onOpenCreateRoom={() => setShowCreateRoom(true)}
              onOpenMessages={() => setNavTab('messages')}
              onNotify={notify}
            />
          ) : (navTab === 'profile_edit' || navTab === 'wallet') && user ? (
            <div className="space-y-2">
              <div className="max-w-7xl mx-auto px-4 sm:px-6">
                <button
                  type="button"
                  onClick={() => setNavTab('profile')}
                  className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-[#F3CF65] inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to Me
                </button>
              </div>
              <ProfileWalletView
                user={user}
                mode={navTab === 'profile_edit' ? 'profile' : 'wallet'}
                onUserUpdated={setUser}
                onLoggedOut={() => {
                  wsClient.disconnect();
                  clearPersistedSession();
                  setActiveRoom(null);
                  setIsRoomMinimized(false);
                  setRoomSpeakerMuted(false);
                  setUser(null);
                  setNavTab('lounges');
                  notify('Signed out.');
                }}
                onNotify={notify}
              />
            </div>
          ) : navTab === 'games' ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-24 md:pb-12 space-y-6">
            {activeSoloGameId && user ? (
              <SoloGameRunner
                gameId={activeSoloGameId}
                user={user}
                onUserUpdated={setUser}
                onBack={() => setActiveSoloGameId(null)}
                onNotify={notify}
              />
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F3CF65]">
                      Royal Games ({GAME_CATALOG.length})
                    </h1>
                    <p className="text-sm text-[#A89EC0] mt-1">
                      TEEN PATTI, LUCK 77, Dragon Tiger, Big Eater, Baccarat &amp; Greedy Lion.
                    </p>
                  </div>

                  <div className="relative sm:w-56">
                    <Search className="w-4 h-4 text-[#8E83A8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={gameSearch}
                      onChange={(e) => setGameSearch(e.target.value)}
                      placeholder="Search games..."
                      className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#130F1F] border border-white/10 text-sm text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {GAME_CATALOG.filter((g) => {
                    const q = gameSearch.trim().toLowerCase();
                    return !q || g.name.toLowerCase().includes(q) || g.description.toLowerCase().includes(q);
                  }).map((g) => (
                    <div
                      key={g.id}
                      className="p-5 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/20 hover:border-[#D4AF37]/60 flex flex-col justify-between gap-4 transition-colors"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start gap-3">
                          <GameArtworkThumb
                            gameId={g.id}
                            name={g.name}
                            size="md"
                            badge={
                              g.id === 'baccarat' || g.id === 'greedylion'
                                ? 'NEW'
                                : g.id === 'teenpatti' || g.id === 'fruitwheel' || g.id === 'dragontiger'
                                ? 'HOT'
                                : '45×'
                            }
                          />
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px] text-[#A89EC0]">
                              <span className="truncate">{g.playersLabel}</span>
                              <span className="font-mono-num text-[#F3CF65] font-bold shrink-0">
                                {g.id === 'baccarat'
                                  ? 'Up to 11×'
                                  : g.id === 'teenpatti'
                                  ? '2.9×'
                                  : g.id === 'fruitwheel'
                                  ? 'Up to 8×'
                                  : 'Up to 45×'}
                              </span>
                            </div>
                            <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">{g.name}</h2>
                          </div>
                        </div>
                        <p className="text-xs text-[#9C92B6] leading-relaxed">{g.description}</p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (!user) {
                            setPendingAction(() => () => setActiveSoloGameId(g.id));
                            setShowAuthModal('login');
                            return;
                          }
                          setActiveSoloGameId(g.id);
                        }}
                        className="w-full min-h-[44px] rounded-xl text-sm font-bold transition-colors bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D]"
                      >
                        Play Now
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          <>
            {roomsError && (
              <div className="max-w-7xl mx-auto px-4 sm:px-6 mb-3">
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-rose-100">
                  <span className="min-w-0 truncate">{roomsError}</span>
                  <button
                    type="button"
                    onClick={() => void loadRooms(true)}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-rose-500/30 hover:bg-rose-500/45 font-bold text-white"
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}
            <RoomLobbyView
              user={user}
              rooms={rooms}
              activeRoomId={activeRoom?.id || null}
            social={social}
            onJoinRoom={(room) => handleRoomClick(room)}
            onOpenCreateRoom={() => {
              if (!user) {
                setPendingAction(() => () => setShowCreateRoom(true));
                setShowAuthModal('register');
                return;
              }
              setShowCreateRoom(true);
            }}
            onOpenRankings={() => setNavTab('rankings')}
            onOpenGames={(soloGameId) => {
              if (soloGameId) {
                if (!user) {
                  setPendingAction(() => () => {
                    setNavTab('games');
                    setActiveSoloGameId(soloGameId);
                  });
                  setShowAuthModal('login');
                  return;
                }
                setNavTab('games');
                setActiveSoloGameId(soloGameId);
              } else {
                setNavTab('games');
              }
            }}
            onOpenFamily={() => setNavTab('family')}
            onOpenMe={() => {
              if (!user) {
                setPendingAction(() => () => setNavTab('profile'));
                setShowAuthModal('login');
                return;
              }
              setNavTab('profile');
            }}
            onOpenAuth={(mode) => setShowAuthModal(mode)}
            onOpenWallet={() => {
              if (!user) {
                setPendingAction(() => () => setNavTab('wallet'));
                setShowAuthModal('login');
                return;
              }
              setNavTab('wallet');
            }}
            onOpenBonds={(tab) => {
              if (!user) {
                setPendingAction(() => () => {
                  setBondsInitialTab(tab);
                  setNavTab('bonds');
                });
                setShowAuthModal('login');
                return;
              }
              setBondsInitialTab(tab);
              setNavTab('bonds');
            }}
            onNotify={notify}
            />
          </>
        )
        )}
      </main>

      {/* Floating Draggable Minimized Voice Room */}
      {activeRoom && user && isRoomMinimized && (
        <MinimizedRoomWidget
          room={activeRoom}
          members={roomMembers}
          currentUserId={user.id}
          music={roomMusic}
          speakerMuted={roomSpeakerMuted}
          onExpand={() => setIsRoomMinimized(false)}
          onLeave={handleLeaveRoom}
          onToggleMic={() => voiceRoomControlsRef.current?.toggleMicMute()}
          onToggleSpeaker={() => voiceRoomControlsRef.current?.toggleSpeakerMute()}
        />
      )}

      {/* Mobile Bottom Navigation Bar — 4-tab royal purple bar (Room, Moment, Message, Me), auto-hidden while typing */}
      {(!activeRoom || isRoomMinimized) && !inActiveDirectChat && !isKeyboardOpen && (
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-gradient-to-r from-[#1A0836]/96 via-[#230B47]/96 to-[#1A0836]/96 backdrop-blur-md border-t border-[#A855F7]/30 pb-safe shadow-2xl">
          <div className="grid grid-cols-4 h-16 items-center">
            {[
              { id: 'lounges', label: 'Room', icon: Home },
              { id: 'moments', label: 'Moment', icon: Sparkles },
              { id: 'messages', label: 'Inbox', icon: Inbox, badge: social.unreadMessagesCount },
              { id: 'profile', label: 'Me', icon: User },
            ].map((item) => {
              const Icon = item.icon;
              const active =
                navTab === item.id ||
                (item.id === 'profile' &&
                  (navTab === 'wallet' ||
                    navTab === 'host_center' ||
                    navTab === 'control' ||
                    navTab === 'rankings' ||
                    navTab === 'family')) ||
                (item.id === 'lounges' && navTab === 'games');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if ((item.id === 'profile' || item.id === 'messages') && !user) {
                      setPendingAction(() => () => setNavTab(item.id as NavTab));
                      setShowAuthModal('login');
                      return;
                    }
                    setNavTab(item.id as NavTab);
                  }}
                  className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                    active ? 'text-[#E879F9]' : 'text-[#C2AEDF]/75'
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-5.5 h-5.5" />
                    {item.badge && item.badge > 0 ? (
                      <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FB7185] text-[10px] font-bold text-white inline-flex items-center justify-center tabular-nums">
                        {Math.min(99, item.badge)}
                      </span>
                    ) : null}
                  </div>
                  <span className="text-[11px] font-semibold leading-none">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Auth Modal */}
      {showAuthModal && (
        <AuthModal
          initialMode={showAuthModal}
          onClose={() => {
            setShowAuthModal(null);
            setPendingAction(null);
          }}
          onSuccess={(token, loggedInUser) => {
            setUser(loggedInUser);
            wsClient.connect(token);
            setShowAuthModal(null);
            notify(`Welcome, ${loggedInUser.displayName}!`);
            if (pendingAction) {
              const fn = pendingAction;
              setPendingAction(null);
              fn();
            }
          }}
        />
      )}

      {/* Create Room Modal */}
      {showCreateRoom && (
        <CreateRoomModal
          user={user}
          onClose={() => setShowCreateRoom(false)}
          onCreated={(room) => {
            setShowCreateRoom(false);
            setRooms((prev) => [room, ...prev]);
            enterRoom(room);
          }}
        />
      )}

      {/* Private Room Passcode Modal */}
      {passcodeRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-[#120F1D] border border-[#D4AF37]/30 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#F3CF65]">Private Room Access</h2>
              <button
                type="button"
                onClick={() => setPasscodeRoom(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#B6ACC8] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#A89EC0]">Enter the passcode for {passcodeRoom.name}.</p>
            {passcodeError && (
              <div className="px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs">
                {passcodeError}
              </div>
            )}
            <form onSubmit={handleVerifyPasscode} className="space-y-3">
              <input
                type="password"
                required
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Room passcode"
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
              />
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] font-bold text-sm"
              >
                Unlock Room
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Offline Indicator */}
      <OfflineIndicator />

      {/* Global Top Running Game Win Ticker Strip (only outside open rooms so room name is never covered) */}
      {winTicker && !(activeRoom && !isRoomMinimized) && (() => {
        const formatWinCoins = (n: number) => {
          if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
          if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
          return Math.floor(n).toLocaleString();
        };
        const winnersList =
          winTicker.winners && winTicker.winners.length > 0
            ? winTicker.winners.slice(0, 3)
            : [{ displayName: winTicker.winnerName, avatarUrl: winTicker.winnerAvatar, payout: winTicker.payout }];
        return (
          <div className="fixed top-2 inset-x-0 z-[90] flex justify-center px-2.5 pointer-events-none">
            <div className="relative max-w-md w-full h-8 rounded-full bg-gradient-to-r from-[#064E3B]/95 via-[#047857]/95 to-[#92400E]/95 border border-[#FDE047]/85 shadow-[0_6px_22px_rgba(0,0,0,0.5)] backdrop-blur-md flex items-center overflow-hidden pr-7">
              <div className="shrink-0 pl-2 pr-1.5 z-10 bg-gradient-to-r from-[#064E3B] via-[#064E3B] to-transparent flex items-center gap-1">
                <img
                  src={winTicker.winnerAvatar || AVATAR_OPTIONS[0].url}
                  alt={winTicker.winnerName}
                  referrerPolicy="no-referrer"
                  className="w-5 h-5 rounded-full object-cover border border-[#FEF08A]"
                />
                <span className="text-[10px] leading-none">🏆</span>
              </div>
              <div className="flex-1 min-w-0 overflow-hidden">
                <div key={winTicker.id} className="animate-win-ticker text-[11px] font-bold text-white">
                  {winnersList.map((w, idx) => (
                    <span key={`${w.displayName}-${idx}`} className="inline-flex items-center mr-3">
                      <span className="text-[#FEF08A] mr-1">{w.displayName}</span>
                      <span className="text-emerald-100">won</span>
                      <span className="mx-1 px-1.5 py-[0.5px] rounded-full bg-black/30 text-[#FDE047] font-mono-num text-[10px]">
                        +{formatWinCoins(w.payout)}
                      </span>
                    </span>
                  ))}
                  <span className="text-white/90">in</span>
                  <span className="ml-1 text-[#FEF08A]">{winTicker.gameName}!</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (winTickerTimerRef.current) {
                    window.clearTimeout(winTickerTimerRef.current);
                    winTickerTimerRef.current = null;
                  }
                  const next = winTickerQueueRef.current.shift() ?? null;
                  setWinTicker(next);
                  if (next) {
                    winTickerTimerRef.current = window.setTimeout(() => {
                      winTickerTimerRef.current = null;
                      setWinTicker(null);
                    }, 7200);
                  }
                }}
                aria-label="Dismiss win ticker"
                className="pointer-events-auto absolute right-1.5 w-5 h-5 rounded-full bg-black/35 text-white flex items-center justify-center"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* Live Official Broadcast Banner */}
      {liveAnnouncement && (
        <div className="fixed top-4 left-3 right-3 sm:left-auto sm:right-4 sm:max-w-md z-50 rounded-2xl bg-gradient-to-r from-[#3A1708]/95 via-[#2A0E52]/95 to-[#180730]/95 border border-[#F3CF65]/70 p-3.5 shadow-2xl backdrop-blur-md flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#FCD34D] to-[#D4AF37] flex items-center justify-center shrink-0">
            <Megaphone className="w-5 h-5 text-[#09080D]" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold text-[#FEF08A] truncate">{liveAnnouncement.title}</div>
            <div className="text-xs text-white/95 line-clamp-2 mt-0.5">{liveAnnouncement.text}</div>
            <div className="text-[10px] text-[#E9D5FF]/80 mt-1">From {liveAnnouncement.senderName}</div>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setLiveAnnouncement(null)}
              aria-label="Dismiss announcement"
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setLiveAnnouncement(null);
                if (activeRoom && !isRoomMinimized) setIsRoomMinimized(true);
                setNavTab('messages');
              }}
              className="px-2.5 py-1 rounded-lg bg-[#D4AF37] text-[#09080D] text-[10px] font-bold"
            >
              Open
            </button>
          </div>
        </div>
      )}

      {/* Live Private Message Notification Banner */}
      {liveDmBanner && !liveAnnouncement && (
        <div className="fixed top-4 left-3 right-3 sm:left-auto sm:right-4 sm:max-w-sm z-50 rounded-2xl bg-gradient-to-r from-[#2A0E52]/96 via-[#1F0B3F]/96 to-[#180730]/96 border border-[#A855F7]/70 p-3 shadow-2xl backdrop-blur-md flex items-center gap-3">
          {liveDmBanner.avatarUrl ? (
            <img
              src={liveDmBanner.avatarUrl}
              alt={liveDmBanner.senderName}
              className="w-10 h-10 rounded-full object-cover border border-[#F3CF65]/50 shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#A855F7] to-[#7C3AED] flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5 text-white" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold text-[#FEF08A] truncate">{liveDmBanner.senderName}</div>
            <div className="text-xs text-white/95 truncate mt-0.5">{liveDmBanner.preview}</div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const target = liveDmBanner.peerId;
                setLiveDmBanner(null);
                if (activeRoom && !isRoomMinimized) setIsRoomMinimized(true);
                setOpenInboxPeerId(target);
                setNavTab('messages');
              }}
              className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-[#09080D] text-[11px] font-bold"
            >
              Open
            </button>
            <button
              type="button"
              onClick={() => setLiveDmBanner(null)}
              aria-label="Dismiss notification"
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto md:max-w-sm z-50 px-4 py-3 rounded-xl bg-[#1A132C] border border-[#D4AF37]/50 text-sm text-[#F7F3EB] shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
