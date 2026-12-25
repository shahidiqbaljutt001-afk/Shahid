import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Ban,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Coins,
  Crown,
  Disc3,
  Eye,
  Flame,
  Flag,
  Gamepad2,
  Gift as GiftIcon,
  Headphones,
  ImagePlus,
  Lock,
  LogOut,
  Mail,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  Music2,
  Palette,
  Pause,
  Play,
  Plus,
  Rocket,
  Search,
  Send,
  Share2,
  Shield,
  Smile,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Tv,
  Unlock,
  Upload,
  UserMinus,
  UserPlus,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Youtube,
} from 'lucide-react';
import {
  canUserManageGifts,
  cleanRoomChatApi,
  deleteCustomGift,
  endRoomPkApi,
  fetchGifts,
  fetchPersonalPageApi,
  fetchProgressionConfigApi,
  fetchRoomContributionsApi,
  refreshYouTubeStatisticsApi,
  searchYouTube,
  submitSafetyReportApi,
  updateRoomControlApi,
  uploadRoomMusic,
  uploadRoomThemeApi,
} from '../services/api';
import { RoomGalleryModal } from './RoomGalleryModal';
import { RoomShareModal } from './RoomShareModal';
import { RoomToolsModal } from './RoomToolsModal';
import { RoomLuckyBagBanner, RoomLuckyBagModal } from './RoomLuckyBagModal';
import { RoomPkBattleBar, RoomPkBattleModal } from './RoomPkBattleModal';
import { RoomActivitySheet } from './RoomActivitySheet';
import { RoomMyItemsSheet } from './RoomMyItemsSheet';
import { CinemaMicSeats } from './CinemaMicSeats';
import {
  DEFAULT_PROGRESSION_SETTINGS,
  getComboMilestoneHit,
  sanitizeProgressionSettings,
  type ProgressionSettings,
} from '../shared/levels';
import {
  DECORATION_CATALOG,
  getChatBubbleClass,
  getEntryEffectConfig,
  getRoomThemeBgClass,
  isDecorationUnlockedForUser,
} from '../shared/decorations';
import {
  GIFT_CATALOG,
  MUSIC_TRACKS,
  ROLE_LABELS,
  isFullScreenGift,
  type GiftCategory,
  type GiftCelebrationPayload,
  type GiftItem,
  type PublicUser,
  type RoomEntryEffectPayload,
  type RoomGameState,
  type RoomLuckyBagState,
  type RoomMember,
  type RoomMessage,
  type RoomMode,
  type RoomMusicState,
  type RoomPkBattleState,
  type RoomSummary,
  type RoomThemeId,
  type UserProfile,
  type YouTubeSearchResult,
} from '../shared/types';
import { AVATAR_OPTIONS } from '../shared/types';
import { VoiceEngine } from '../services/voiceEngine';
import { MusicEngine } from '../services/musicEngine';
import {
  getRecentWinBanners,
  subscribeWinBanner,
  type WinBannerEvent,
} from '../services/winTicker';
import { playGiftSfx, playWinSfx } from '../services/sfx';
import { RoomGamesPanel } from './RoomGamesPanel';
import { BaccaratLiveGame } from './games/BaccaratLiveGame';
import { BigEaterGame } from './games/BigEaterGame';
import { DragonTigerGame } from './games/DragonTigerGame';
import { FruitWheelGame } from './games/FruitWheelGame';
import { GreedyLionGame } from './games/GreedyLionGame';
import { TeenPattiLiveGame } from './games/TeenPattiLiveGame';
import { GameArtworkThumb } from './games/GameArtworkThumb';
import { SoloGameRunner } from './games/SoloGameRunner';
import { YouTubeRoomPlayer } from './YouTubeRoomPlayer';
import { CreateGiftModal } from './CreateGiftModal';
import { AvatarWithFrame } from './AvatarWithFrame';
import { PersonalPageModal } from './PersonalPageModal';
import { CpVideoGiftShow } from './CpVideoGiftShow';
import { RoomThemeBackdrop } from './RoomThemeBackdrop';
import { LoungeThemeStudioModal } from './LoungeThemeStudioModal';
import { RoomContributionSheet } from './RoomContributionSheet';
import { RoomProfileSheet } from './RoomProfileSheet';
import { RoomSettingScreen } from './RoomSettingScreen';
import { LevelBadge } from './LevelBadges';
import { GiftComboOverlay, type ActiveComboSession } from './GiftComboOverlay';
import { TransparentGiftStage } from './TransparentGiftStage';
import {
  FALLBACK_MEDIA,
  getGiftFallbackThumbnail,
  getRoomCoverFallback,
  handleImageFallbackError,
  resolveGiftAnimationUrl,
  resolveGiftIconUrl,
  resolveRoomCoverUrl,
} from '../shared/r2Media';

export interface VoiceRoomControls {
  toggleMicMute: () => void;
  toggleSpeakerMute: () => void;
}

interface VoiceRoomViewProps {
  room: RoomSummary;
  user: UserProfile;
  members: RoomMember[];
  music: RoomMusicState;
  messages: RoomMessage[];
  game: RoomGameState;
  stageLocked: boolean;
  lockedSeats: number[];
  roomTheme?: RoomThemeId;
  luckyBags?: RoomLuckyBagState[];
  onLuckyBagsUpdated?: (bags: RoomLuckyBagState[]) => void;
  pkBattle?: RoomPkBattleState | null;
  onPkUpdated?: (pk: RoomPkBattleState | null) => void;
  entryEffect?: RoomEntryEffectPayload | null;
  onDismissEntryEffect?: () => void;
  celebration: GiftCelebrationPayload | null;
  onDismissCelebration: () => void;
  sendWs: (payload: Record<string, unknown>) => void;
  onWsEventSubscribe: (fn: (data: Record<string, unknown>) => void) => () => void;
  onUserUpdated: (user: UserProfile) => void;
  onMinimizeRoom: () => void;
  onLeaveRoom: () => void;
  onOpenPersonalWardrobe?: () => void;
  onOpenInbox?: () => void;
  onNotify: (msg: string) => void;
  speakerMuted?: boolean;
  onToggleSpeakerMute?: () => void;
  controlsRef?: React.MutableRefObject<VoiceRoomControls | null>;
}

const CREST_FALLBACK = '/src/assets/images/royal_jutt_crest_1797175834249.jpg';
const QUICK_REACTIONS = ['🔥', '❤️', '👑', '🎉', '👏', '💎', '🌹', '🥳'];

function formatCompactCoins(val: number): string {
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return val.toLocaleString();
}

function formatCompactSeatCoins(val: number): string {
  const n = Math.max(0, Math.floor(val));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return n.toLocaleString();
}

export const VoiceRoomView: React.FC<VoiceRoomViewProps> = ({
  room,
  user,
  members,
  music,
  messages,
  game,
  stageLocked,
  lockedSeats,
  roomTheme,
  luckyBags = [],
  onLuckyBagsUpdated,
  pkBattle = null,
  onPkUpdated,
  entryEffect,
  onDismissEntryEffect,
  celebration,
  onDismissCelebration,
  sendWs,
  onWsEventSubscribe,
  onUserUpdated,
  onMinimizeRoom,
  onLeaveRoom,
  onOpenPersonalWardrobe,
  onOpenInbox,
  onNotify,
  speakerMuted = false,
  onToggleSpeakerMute,
  controlsRef,
}) => {
  const [feedFilter, setFeedFilter] = useState<'all' | 'chat' | 'gift'>('all');
  const [feedExpanded, setFeedExpanded] = useState(false);
  const [chatComposerOpen, setChatComposerOpen] = useState(false);
  const [chatText, setChatText] = useState('');
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>([]);
  const [showRoomChat, setShowRoomChat] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('royal_jutt_room_chat_on');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [showGiftEffects, setShowGiftEffects] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('royal_jutt_room_effects_on');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [chatEmojiOpen, setChatEmojiOpen] = useState(false);
  const [luckyBackupOrb, setLuckyBackupOrb] = useState<{
    id: string;
    coins: number;
    senderName: string;
    giftName: string;
    combo: number;
  } | null>(null);
  const luckyBackupTimerRef = useRef<number | null>(null);
  const seenGiftMessageIdsRef = useRef(
    new Set(messages.filter((message) => message.type === 'gift').map((message) => message.id))
  );
  const creditedGiftIdsRef = useRef(
    new Set(messages.filter((message) => message.type === 'gift').map((message) => message.id))
  );
  const seenFullScreenCelebrationIdsRef = useRef(
    new Set(messages.filter((message) => message.type === 'gift').map((message) => message.id))
  );
  const seenLuckyOrbIdsRef = useRef<Set<string>>(new Set());
  const fullScreenFallbackTimersRef = useRef<number[]>([]);

  useEffect(() => {
    setCanManageGifts(canUserManageGifts(user));
  }, [user]);

  useEffect(() => {
    try {
      window.localStorage.setItem('royal_jutt_room_chat_on', showRoomChat ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [showRoomChat]);

  useEffect(() => {
    try {
      window.localStorage.setItem('royal_jutt_room_effects_on', showGiftEffects ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [showGiftEffects]);

  const [giftTargetId, setGiftTargetId] = useState<string>(user.id);
  const [showGiftTray, setShowGiftTray] = useState(false);
  const [giftFilter, setGiftFilter] = useState<'all' | GiftCategory | 'video'>('classic');
  const [giftQty, setGiftQty] = useState<number>(1);
  const [selectedGiftId, setSelectedGiftId] = useState<string>('love_bouquet_hands');
  const [builtInGifts, setBuiltInGifts] = useState<GiftItem[]>(GIFT_CATALOG);
  const [customGifts, setCustomGifts] = useState<GiftItem[]>([]);
  const [showCreateGiftModal, setShowCreateGiftModal] = useState(false);
  const [canManageGifts, setCanManageGifts] = useState(false);
  const [giftVideoMuted, setGiftVideoMuted] = useState(false);
  const [giftVideoFitCover, setGiftVideoFitCover] = useState(true);
  const [replayedGift, setReplayedGift] = useState<GiftCelebrationPayload | null>(null);
  const [comboState, setComboState] = useState<{ giftId: string; receiverId: string; count: number; seq: number } | null>(null);
  const [progConfig, setProgConfig] = useState<ProgressionSettings>(DEFAULT_PROGRESSION_SETTINGS);
  const [externalCombo, setExternalCombo] = useState<ActiveComboSession | null>(null);
  const [pendingCoinSpend, setPendingCoinSpend] = useState(0);
  const comboTimerRef = useRef<number | null>(null);
  const pendingSpendTimerRef = useRef<number | null>(null);
  const [seatGiftBursts, setSeatGiftBursts] = useState<
    Record<
      string,
      {
        seq: number;
        gift: GiftItem;
        combo: number;
        senderName: string;
        receiverName: string;
        totalCost: number;
      }
    >
  >({});
  const seatGiftTimersRef = useRef<Record<string, number>>({});
  const [liveGiftStrip, setLiveGiftStrip] = useState<{
    seq: number;
    senderName: string;
    receiverName: string;
    gift: GiftItem;
    combo: number;
    totalCost: number;
  } | null>(null);
  const liveGiftStripTimerRef = useRef<number | null>(null);
  const [seatVideoCoinFlashes, setSeatVideoCoinFlashes] = useState<
    Record<string, { seq: number; amount: number }>
  >({});
  const seatVideoFlashTimersRef = useRef<Record<string, number>>({});

  const triggerSeatVideoFlash = useCallback((userId: string, amount: number) => {
    if (!userId || amount <= 0) return;
    setSeatVideoCoinFlashes((prev) => ({
      ...prev,
      [userId]: { seq: Date.now() + Math.random(), amount },
    }));
    if (seatVideoFlashTimersRef.current[userId]) {
      window.clearTimeout(seatVideoFlashTimersRef.current[userId]);
    }
    seatVideoFlashTimersRef.current[userId] = window.setTimeout(() => {
      setSeatVideoCoinFlashes((prev) => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
    }, 4500);
  }, []);

  const showLuckyWinback = useCallback((reward: {
    id: string;
    coins: number;
    senderName: string;
    giftName: string;
    combo: number;
  }) => {
    if (reward.id && seenLuckyOrbIdsRef.current.has(reward.id)) return;
    if (reward.id) seenLuckyOrbIdsRef.current.add(reward.id);
    setLuckyBackupOrb(reward);
    if (luckyBackupTimerRef.current) {
      window.clearTimeout(luckyBackupTimerRef.current);
    }
    luckyBackupTimerRef.current = window.setTimeout(() => {
      setLuckyBackupOrb(null);
    }, 2250);
  }, []);

  const [musicDrawerOpen, setMusicDrawerOpen] = useState(false);
  const [gamesDrawerOpen, setGamesDrawerOpen] = useState(false);
  const [inRoomGameView, setInRoomGameView] = useState<'picker' | 'luck77_splash' | 'luck77' | 'all_games' | string>('picker');
  const [splashProgress, setSplashProgress] = useState(32);
  const [recentRoomWins, setRecentRoomWins] = useState<WinBannerEvent[]>(() => getRecentWinBanners());
  const [controlsDrawerOpen, setControlsDrawerOpen] = useState(false);
  const [themeStudioOpen, setThemeStudioOpen] = useState(false);
  const [roomGalleryOpen, setRoomGalleryOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [toolsModalOpen, setToolsModalOpen] = useState(false);
  const [luckyBagModalOpen, setLuckyBagModalOpen] = useState(false);
  const [pkModalOpen, setPkModalOpen] = useState(false);
  const [activitySheetOpen, setActivitySheetOpen] = useState(false);
  const [myItemsSheetOpen, setMyItemsSheetOpen] = useState(false);
  const [localClearedBeforeTs, setLocalClearedBeforeTs] = useState<number>(0);
  const [exitPromptOpen, setExitPromptOpen] = useState(false);
  const [wealthDrawerOpen, setWealthDrawerOpen] = useState(false);
  const [roomProfileOpen, setRoomProfileOpen] = useState(false);
  const [roomSettingsOpen, setRoomSettingsOpen] = useState(false);
  const [roomOverride, setRoomOverride] = useState<RoomSummary>(room);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [selectedSeatInfo, setSelectedSeatInfo] = useState<{
    seatIndex: number;
    member: RoomMember | null;
  } | null>(null);
  const [personalPageUser, setPersonalPageUser] = useState<PublicUser | null>(null);
  const [floatingReaction, setFloatingReaction] = useState<string | null>(null);

  const [micLevel, setMicLevel] = useState(0);
  const [speakerVol, setSpeakerVol] = useState(90);
  const [musicVol, setMusicVol] = useState(40);
  const [loopbackOn, setLoopbackOn] = useState(false);
  const [remoteSpeakingMap, setRemoteSpeakingMap] = useState<Record<string, boolean>>({});
  const [eqBars, setEqBars] = useState<number[]>([14, 20, 12, 22, 16, 14]);
  const [customUrl, setCustomUrl] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [uploadingMusic, setUploadingMusic] = useState(false);
  const [musicSourceTab, setMusicSourceTab] = useState<'studio' | 'youtube'>('studio');
  const [ytQuery, setYtQuery] = useState('');
  const [ytResults, setYtResults] = useState<YouTubeSearchResult[]>([]);
  const [ytSearching, setYtSearching] = useState(false);
  const [ytStatsError, setYtStatsError] = useState<string | null>(null);
  const ytResultIds = ytResults.map((item) => item.videoId).join(',');
  const ytSearchSeqRef = useRef(0);
  const ytInitialLoadedRef = useRef(false);

  const runYouTubeSongSearch = useCallback(
    async (rawQuery: string, notifyOnEmpty = false) => {
      const q = rawQuery.trim();
      if (!q) return;
      const reqId = ++ytSearchSeqRef.current;
      setYtSearching(true);
      try {
        const results = await searchYouTube(q);
        if (ytSearchSeqRef.current !== reqId) return;
        setYtResults(results);
        setYtStatsError(null);
        if (notifyOnEmpty && results.length === 0) {
          onNotify('No matching songs found. Try another song or singer name.');
        }
      } catch (err) {
        if (ytSearchSeqRef.current !== reqId) return;
        if (notifyOnEmpty) {
          onNotify(err instanceof Error ? err.message : 'Unable to search YouTube right now.');
        }
      } finally {
        if (ytSearchSeqRef.current === reqId) {
          setYtSearching(false);
        }
      }
    },
    [onNotify]
  );

  // Auto-search YouTube by song name as the user types (no URL required), or load popular songs when opened
  useEffect(() => {
    if (!musicDrawerOpen || musicSourceTab !== 'youtube') {
      ytInitialLoadedRef.current = false;
      return;
    }
    const q = ytQuery.trim();
    if (!q) {
      if (!ytInitialLoadedRef.current && ytResults.length === 0 && !ytSearching) {
        ytInitialLoadedRef.current = true;
        void runYouTubeSongSearch('Latest Punjabi & Urdu Hit Songs', false);
      }
      return;
    }
    if (q.length < 2) return;
    const timer = window.setTimeout(() => {
      void runYouTubeSongSearch(q, false);
    }, 420);
    return () => window.clearTimeout(timer);
  }, [musicDrawerOpen, musicSourceTab, ytQuery, ytResults.length, ytSearching, runYouTubeSongSearch]);

  useEffect(() => {
    if (musicSourceTab !== 'youtube' || !ytResultIds) return;
    let active = true;
    const refresh = async () => {
      try {
        const statistics = await refreshYouTubeStatisticsApi(ytResultIds.split(','));
        if (!active) return;
        setYtResults((current) => current.map((item) => ({
          ...item,
          statistics: statistics[item.videoId] ?? null,
        })));
        setYtStatsError(null);
      } catch (error) {
        if (active) {
          setYtStatsError(error instanceof Error ? error.message : 'YouTube counts could not be refreshed.');
        }
      }
    };
    const interval = window.setInterval(() => void refresh(), 60_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [musicSourceTab, ytResultIds]);

  const [roomNameDraft, setRoomNameDraft] = useState(room.name);
  const [roomNumberDraft, setRoomNumberDraft] = useState(room.roomNumber || '');
  const [roomTopicDraft, setRoomTopicDraft] = useState(room.topic);
  const [savingRoomMeta, setSavingRoomMeta] = useState(false);
  const [uploadingRoomBg, setUploadingRoomBg] = useState(false);
  const [seatSentCoins, setSeatSentCoins] = useState<Record<string, number>>({});
  const [seatReceivedCoins, setSeatReceivedCoins] = useState<Record<string, number>>({});

  const voiceRef = useRef<VoiceEngine | null>(null);
  const musicRef = useRef<MusicEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const roomBgFileRef = useRef<HTMLInputElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const feedListRef = useRef<HTMLDivElement | null>(null);
  const giftVideoRef = useRef<HTMLVideoElement | null>(null);
  const membersRef = useRef<RoomMember[]>(members);
  membersRef.current = members;

  // Reset optimistic pending spend whenever real server coin balance updates
  useEffect(() => {
    setPendingCoinSpend(0);
    if (pendingSpendTimerRef.current) {
      window.clearTimeout(pendingSpendTimerRef.current);
      pendingSpendTimerRef.current = null;
    }
  }, [user.coins]);

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      if (comboTimerRef.current) window.clearTimeout(comboTimerRef.current);
      if (pendingSpendTimerRef.current) window.clearTimeout(pendingSpendTimerRef.current);
      if (liveGiftStripTimerRef.current) window.clearTimeout(liveGiftStripTimerRef.current);
      if (luckyBackupTimerRef.current) window.clearTimeout(luckyBackupTimerRef.current);
      Object.values(seatGiftTimersRef.current).forEach((t) => window.clearTimeout(t));
      Object.values(seatVideoFlashTimersRef.current).forEach((t) => window.clearTimeout(t));
      fullScreenFallbackTimersRef.current.forEach((t) => window.clearTimeout(t));
      fullScreenFallbackTimersRef.current = [];
    };
  }, []);

  // Load room-wide received & sent coin totals per user on room entry
  useEffect(() => {
    let active = true;
    setSeatSentCoins({});
    setSeatReceivedCoins({});
    fetchRoomContributionsApi(room.id, 'all')
      .then((res) => {
        if (!active) return;
        const sentMap: Record<string, number> = res.sentTotals ? { ...res.sentTotals } : {};
        if (!res.sentTotals) {
          for (const c of res.contributors) {
            sentMap[c.userId] = c.totalCoins;
          }
        }
        setSeatSentCoins(sentMap);
        setSeatReceivedCoins(res.receivedTotals ? { ...res.receivedTotals } : {});
      })
      .catch(() => {
        // ignore transient error
      });
    return () => {
      active = false;
    };
  }, [room.id]);

  // Keep default gift recipient pointing at a valid member in the room
  useEffect(() => {
    if (!members.some((m) => m.userId === giftTargetId)) {
      setGiftTargetId(members[0]?.userId || user.id);
    }
  }, [members, giftTargetId, user.id]);

  useEffect(() => {
    setRoomNameDraft(room.name);
    setRoomNumberDraft(room.roomNumber || '');
    setRoomTopicDraft(room.topic);
    setRoomOverride(room);
  }, [
    room.id,
    room.name,
    room.roomNumber,
    room.topic,
    room.announcement,
    room.roomMode,
    room.chatPermission,
    room.micPermission,
    room.superMicEnabled,
    room.maxSeats,
    room.isPrivate,
    room.coverUrl,
    room.customBgUrl,
    room.roomAdminIds,
    room.blacklistIds,
  ]);

  const myMember = useMemo(() => members.find((m) => m.userId === user.id), [members, user.id]);
  const amSeated = myMember?.seatIndex !== null && myMember?.seatIndex !== undefined;
  const amSeatedRef = useRef(amSeated);
  amSeatedRef.current = amSeated;
  const isRoomAdminListed = Boolean(
    (roomOverride.id === room.id ? roomOverride.roomAdminIds : room.roomAdminIds)?.includes(user.id)
  );
  const canControlRoom = Boolean(
    myMember?.isHost || isRoomAdminListed || ['super_admin', 'admin', 'bd'].includes(user.role)
  );
  const isVipMember = user.vipTier === 'vip' || user.vipTier === 'svip';
  const canCustomizeTheme = canControlRoom || isVipMember;

  const activeFullScreenGift = celebration || replayedGift;
  const activeFullScreenRef = useRef<GiftCelebrationPayload | null>(activeFullScreenGift);
  activeFullScreenRef.current = activeFullScreenGift;
  const [giftVideoFallback, setGiftVideoFallback] = useState(false);
  useEffect(() => {
    setGiftVideoFallback(false);
  }, [celebration?.eventId, replayedGift?.eventId]);
  const lastStartedVideoEventKeyRef = useRef<string>('');
  const closeActiveGift = () => {
    setReplayedGift(null);
    setGiftVideoFallback(false);
    if (celebration) onDismissCelebration();
  };

  const prevWinnerRef = useRef<string | null>(null);
  useEffect(() => {
    if (game.type === 'ludo' || game.type === 'tictactoe') {
      if (game.winnerId && prevWinnerRef.current !== game.winnerId) {
        playWinSfx();
      }
      prevWinnerRef.current = game.winnerId;
    } else {
      prevWinnerRef.current = null;
    }
  }, [game]);

  useEffect(() => {
    if ((celebration || replayedGift) && !giftVideoMuted) {
      playGiftSfx();
    }
  }, [celebration, replayedGift, giftVideoMuted]);

  useEffect(() => {
    if (!replayedGift) return;
    const isVideo = isFullScreenGift(replayedGift.gift);
    const timeoutMs = isVideo ? 60000 : 4200;
    const timer = setTimeout(() => {
      setReplayedGift((curr) => (curr === replayedGift ? null : curr));
    }, timeoutMs);
    return () => clearTimeout(timer);
  }, [replayedGift]);

  const attemptPlayGiftVideo = useCallback((videoEl: HTMLVideoElement | null, restartFromZero = false) => {
    if (!videoEl) return;
    if (restartFromZero) {
      try {
        videoEl.currentTime = 0;
      } catch {
        // ignore seek errors before metadata loads
      }
    }
    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Fallback to muted autoplay if browser blocks unmuted autoplay
        setGiftVideoMuted(true);
        videoEl.muted = true;
        videoEl.play().catch(() => {});
      });
    }
  }, []);

  useEffect(() => {
    const videoEl = giftVideoRef.current;
    if (!videoEl || !activeFullScreenGift?.gift.videoUrl || !isFullScreenGift(activeFullScreenGift.gift)) {
      lastStartedVideoEventKeyRef.current = '';
      return;
    }
    const eventKey = `${activeFullScreenGift.eventId || ''}:${activeFullScreenGift.gift.id}:${activeFullScreenGift.gift.videoUrl}`;
    const isNewEvent = lastStartedVideoEventKeyRef.current !== eventKey;
    lastStartedVideoEventKeyRef.current = eventKey;
    attemptPlayGiftVideo(videoEl, isNewEvent);
  }, [activeFullScreenGift, attemptPlayGiftVideo]);

  const loadCustomGifts = async () => {
    try {
      const res = await fetchGifts();
      setBuiltInGifts(res.builtIn || GIFT_CATALOG);
      setCustomGifts(res.custom || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadCustomGifts();
    fetchProgressionConfigApi()
      .then((res) => {
        if (res?.config) setProgConfig(sanitizeProgressionSettings(res.config));
      })
      .catch(() => {});
    const unsubGift = onWsEventSubscribe((data) => {
      if (data.type === 'gift:catalog-updated') {
        loadCustomGifts();
      } else if (data.type === 'progression:config-updated' && data.config) {
        setProgConfig(sanitizeProgressionSettings(data.config));
      } else if (data.type === 'error') {
        // Clear optimistic pending spend if a rapid send failed server validation (e.g., insufficient coins)
        setPendingCoinSpend(0);
        if (typeof data.message === 'string' && /gift|coins/i.test(data.message)) {
          setExternalCombo(null);
          setComboState(null);
        }
      } else if (data.type === 'gift:celebrate') {
        const gift = data.gift as GiftItem | undefined;
        if (!gift) return;
        const eventId = typeof data.eventId === 'string' ? data.eventId : '';
        const senderId = typeof data.senderId === 'string' ? data.senderId : '';
        const receiverId = typeof data.receiverId === 'string' ? data.receiverId : '';
        const senderName = String(data.senderName || 'Someone');
        const receiverName = String(data.receiverName || 'Member');
        const qty = typeof data.quantity === 'number' && data.quantity > 0 ? data.quantity : 1;
        const totalCost =
          typeof data.totalCost === 'number' && data.totalCost >= 0
            ? data.totalCost
            : gift.cost;
        const serverComboCount =
          typeof data.comboCount === 'number' && data.comboCount > 0 ? data.comboCount : qty;
        const serverMilestone =
          typeof data.comboMilestone === 'number' ? data.comboMilestone : null;
        const serverWindowMs =
          typeof data.comboWindowMs === 'number' && data.comboWindowMs >= 1500
            ? data.comboWindowMs
            : progConfig.comboWindowMs;

        // Immediately update receiver & sender room coin totals for everyone in the room (deduped independently of visual burst)
        const shouldCredit = !eventId || !creditedGiftIdsRef.current.has(eventId);
        if (shouldCredit) {
          if (eventId) creditedGiftIdsRef.current.add(eventId);
          if (receiverId && totalCost > 0) {
            setSeatReceivedCoins((prev) => ({
              ...prev,
              [receiverId]: (prev[receiverId] || 0) + totalCost,
            }));
          }
          if (senderId && totalCost > 0) {
            setSeatSentCoins((prev) => ({
              ...prev,
              [senderId]: (prev[senderId] || 0) + totalCost,
            }));
          }
        }

        // Sync sender's external Combo button with exact server-verified count & milestone for all gifts
        if (senderId === user.id && progConfig.comboEnabled) {
          const unitGiftCost = Math.max(1, Math.round(totalCost / qty));
          const baseGift: GiftItem = qty > 1 ? { ...gift, name: gift.name.replace(/ x\d+$/, ''), cost: unitGiftCost } : gift;
          setExternalCombo((prev) => {
            const sameCombo =
              prev && prev.gift.id === baseGift.id && prev.receiverId === receiverId;
            return {
              gift: sameCombo ? prev.gift : baseGift,
              receiverId,
              receiverName,
              quantity: qty,
              count: serverComboCount,
              expiresAt: Date.now() + serverWindowMs,
              windowMs: serverWindowMs,
              seq: Date.now() + Math.random(),
              milestoneHit: serverMilestone ?? (sameCombo ? prev.milestoneHit : null),
            };
          });
        }

        const isFullScreen = isFullScreenGift(gift);
        if (isFullScreen) {
          if (eventId) seenFullScreenCelebrationIdsRef.current.add(eventId);
          // Close the tray cleanly when a full-screen video/CP gift plays so returning shows the room
          setShowGiftTray(false);
          if (receiverId && totalCost > 0) {
            triggerSeatVideoFlash(receiverId, totalCost);
          }
        } else if (!eventId || !seenGiftMessageIdsRef.current.has(eventId)) {
          if (eventId) seenGiftMessageIdsRef.current.add(eventId);
          // Small normal / lucky gift animation: play subtle sound & pop +coins directly above receiver's ID
          playGiftSfx();
          const targetKey = receiverId || receiverName;
          setSeatGiftBursts((prev) => ({
            ...prev,
            [targetKey]: {
              seq: Date.now() + Math.random(),
              gift,
              combo: serverComboCount,
              senderName,
              receiverName,
              totalCost,
            },
          }));
          if (seatGiftTimersRef.current[targetKey]) {
            window.clearTimeout(seatGiftTimersRef.current[targetKey]);
          }
          seatGiftTimersRef.current[targetKey] = window.setTimeout(() => {
            setSeatGiftBursts((prev) => {
              const next = { ...prev };
              delete next[targetKey];
              return next;
            });
          }, 2150);

          // Centered live gift strip below showing flower/icon + sender -> receiver + coins + combo
          setLiveGiftStrip((prev) => ({
            seq: Date.now() + Math.random(),
            senderName,
            receiverName,
            gift,
            combo: serverComboCount,
            totalCost:
              prev &&
              prev.senderName === senderName &&
              prev.receiverName === receiverName &&
              prev.gift.id === gift.id &&
              serverComboCount > prev.combo
                ? prev.totalCost + totalCost
                : totalCost,
          }));
          if (liveGiftStripTimerRef.current) {
            window.clearTimeout(liveGiftStripTimerRef.current);
          }
          liveGiftStripTimerRef.current = window.setTimeout(() => {
            setLiveGiftStrip(null);
          }, 3800);
        }

        // Compact round Golden Egg winback orb (deduped by event/reward id)
        const backupCoins =
          typeof data.luckyBackupCoins === 'number' && data.luckyBackupCoins > 0
            ? Math.floor(data.luckyBackupCoins)
            : typeof data.luckyBonusCoins === 'number' && data.luckyBonusCoins > 0
              ? Math.floor(data.luckyBonusCoins)
              : 0;
        if (backupCoins > 0) {
          const orbId = String(data.luckyBackupEventId || eventId || Date.now());
          showLuckyWinback({
            id: orbId,
            coins: backupCoins,
            senderName,
            giftName: gift.name,
            combo: serverComboCount,
          });
        }
      }
    });
    return () => {
      unsubGift();
    };
  }, [
    onWsEventSubscribe,
    canManageGifts,
    user.id,
    progConfig.comboEnabled,
    progConfig.comboWindowMs,
    showLuckyWinback,
    triggerSeatVideoFlash,
  ]);

  useEffect(() => {
    const now = Date.now();
    const catalog = [...customGifts, ...builtInGifts];
    for (const message of messages) {
      if (message.type !== 'gift') continue;
      const age = now - Date.parse(message.createdAt);
      if (!Number.isFinite(age) || age > 12_000) {
        seenGiftMessageIdsRef.current.add(message.id);
        creditedGiftIdsRef.current.add(message.id);
        seenFullScreenCelebrationIdsRef.current.add(message.id);
        continue;
      }
      const gift = catalog.find((item) => item.id === message.giftId);
      if (!gift) continue;

      const quantity = Math.max(1, message.comboCount || 1);
      const totalCost = Math.max(0, message.giftCost || gift.cost * quantity);
      const receiver = members.find((member) => member.userId === message.receiverId);
      const receiverName = receiver?.displayName || 'Room Member';

      // Ensure seat received & sent coin counters always credit once even if messages arrives before gift:celebrate
      if (!creditedGiftIdsRef.current.has(message.id)) {
        creditedGiftIdsRef.current.add(message.id);
        if (message.receiverId && totalCost > 0) {
          const targetKey = message.receiverId;
          setSeatReceivedCoins((prev) => ({
            ...prev,
            [targetKey]: (prev[targetKey] || 0) + totalCost,
          }));
        }
        if (totalCost > 0) {
          setSeatSentCoins((prev) => ({
            ...prev,
            [message.userId]: (prev[message.userId] || 0) + totalCost,
          }));
        }
      }

      if (message.luckyWinbackCoins && message.luckyWinbackCoins > 0) {
        showLuckyWinback({
          id: message.id,
          coins: Math.floor(message.luckyWinbackCoins),
          senderName: message.displayName,
          giftName: gift.name,
          combo: quantity,
        });
      }

      if (isFullScreenGift(gift)) {
        seenGiftMessageIdsRef.current.add(message.id);
        if (message.receiverId && totalCost > 0) {
          triggerSeatVideoFlash(message.receiverId, totalCost);
        }
        if (!seenFullScreenCelebrationIdsRef.current.has(message.id)) {
          const fallbackTimer = window.setTimeout(() => {
            if (
              seenFullScreenCelebrationIdsRef.current.has(message.id) ||
              activeFullScreenRef.current?.eventId === message.id
            ) {
              return;
            }
            seenFullScreenCelebrationIdsRef.current.add(message.id);
            setShowGiftTray(false);
            setReplayedGift({
              eventId: message.id,
              senderId: message.userId,
              senderName: message.displayName,
              receiverId: message.receiverId,
              receiverName,
              quantity,
              totalCost,
              gift,
              luckyMultiplier: null,
              luckyBonusCoins: message.luckyWinbackCoins ?? null,
            });
          }, 180);
          fullScreenFallbackTimersRef.current.push(fallbackTimer);
        }
        continue;
      }

      if (seenGiftMessageIdsRef.current.has(message.id)) continue;
      seenGiftMessageIdsRef.current.add(message.id);
      playGiftSfx();
      if (message.receiverId) {
        const targetKey = message.receiverId;
        setSeatGiftBursts((prev) => ({
          ...prev,
          [targetKey]: {
            seq: Date.now() + Math.random(),
            gift,
            combo: quantity,
            senderName: message.displayName,
            receiverName,
            totalCost,
          },
        }));
        if (seatGiftTimersRef.current[targetKey]) {
          window.clearTimeout(seatGiftTimersRef.current[targetKey]);
        }
        seatGiftTimersRef.current[targetKey] = window.setTimeout(() => {
          setSeatGiftBursts((prev) => {
            const next = { ...prev };
            delete next[targetKey];
            return next;
          });
        }, 2150);
      }
      setLiveGiftStrip({
        seq: Date.now() + Math.random(),
        senderName: message.displayName,
        receiverName,
        gift,
        combo: quantity,
        totalCost,
      });
      if (liveGiftStripTimerRef.current) {
        window.clearTimeout(liveGiftStripTimerRef.current);
      }
      liveGiftStripTimerRef.current = window.setTimeout(() => setLiveGiftStrip(null), 3800);
    }
  }, [messages, members, customGifts, builtInGifts, showLuckyWinback, triggerSeatVideoFlash]);

  useEffect(() => {
    setRecentRoomWins(getRecentWinBanners());
    return subscribeWinBanner(() => {
      setRecentRoomWins(getRecentWinBanners());
    });
  }, []);

  useEffect(() => {
    if (inRoomGameView !== 'luck77_splash' && inRoomGameView !== 'bigeater_splash') return;
    const nextView = inRoomGameView === 'bigeater_splash' ? 'bigeater' : 'luck77';
    setSplashProgress(15);
    const p1 = window.setTimeout(() => setSplashProgress(58), 260);
    const p2 = window.setTimeout(() => setSplashProgress(100), 680);
    const done = window.setTimeout(() => setInRoomGameView(nextView), 980);
    return () => {
      window.clearTimeout(p1);
      window.clearTimeout(p2);
      window.clearTimeout(done);
    };
  }, [inRoomGameView]);

  useEffect(() => {
    const other = members.find((m) => m.userId !== user.id);
    if (other && giftTargetId === user.id) {
      setGiftTargetId(other.userId);
    }
  }, [members, user.id, giftTargetId]);

  useEffect(() => {
    if (chatComposerOpen) {
      setTimeout(() => chatInputRef.current?.focus(), 60);
    }
  }, [chatComposerOpen]);

  useEffect(() => {
    const el = feedListRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, feedFilter]);

  useEffect(() => {
    const voice = new VoiceEngine({
      sendSignal: (payload) => sendWs(payload),
      onSpeakingChange: (speaking, level) => {
        setMicLevel(level);
        sendWs({ type: 'voice:speaking', isSpeaking: speaking });
      },
      onRemoteSpeakingChange: (uid, speaking) => {
        setRemoteSpeakingMap((prev) => (prev[uid] === speaking ? prev : { ...prev, [uid]: speaking }));
      },
      onError: (msg) => onNotify(msg),
    });
    voiceRef.current = voice;

    const musicEngine = new MusicEngine((_pos, bars) => {
      setEqBars(bars);
    });
    musicEngine.setVolume(musicVol / 100);
    musicRef.current = musicEngine;

    const unsub = onWsEventSubscribe((data) => {
      const t = data.type;
      if (t === 'rtc:offer' && typeof data.fromUserId === 'string' && data.sdp) {
        voice.handleOffer(data.fromUserId, data.sdp as RTCSessionDescriptionInit, user.id, amSeatedRef.current);
      } else if (t === 'rtc:answer' && typeof data.fromUserId === 'string' && data.sdp) {
        voice.handleAnswer(data.fromUserId, data.sdp as RTCSessionDescriptionInit);
      } else if (t === 'rtc:ice' && typeof data.fromUserId === 'string' && data.candidate) {
        voice.handleIce(data.fromUserId, data.candidate as RTCIceCandidateInit);
      } else if (t === 'rtc:peer-left' && typeof data.userId === 'string') {
        voice.closePeer(data.userId);
      } else if (t === 'rtc:renegotiate' && typeof data.userId === 'string') {
        const peer = membersRef.current.find((m) => m.userId === data.userId);
        voice.resetPeerConnection(data.userId, user.id, amSeatedRef.current, peer?.seatIndex !== null);
      }
    });

    return () => {
      unsub();
      voice.destroy();
      musicEngine.destroy();
      voiceRef.current = null;
      musicRef.current = null;
    };
  }, [user.id, onWsEventSubscribe]);

  useEffect(() => {
    voiceRef.current?.syncPeers(members, user.id, amSeated);
  }, [members, user.id, amSeated]);

  useEffect(() => {
    musicRef.current?.syncState(music);
  }, [music]);

  useEffect(() => {
    voiceRef.current?.setSpeakerVolume(speakerMuted ? 0 : speakerVol / 100);
  }, [speakerVol, speakerMuted]);

  useEffect(() => {
    musicRef.current?.setVolume(speakerMuted ? 0 : musicVol / 100);
  }, [musicVol, speakerMuted]);

  const handleTakeSeat = async (seatIndex: number) => {
    voiceRef.current?.unlockAudioPlayback();
    musicRef.current?.unlock();
    const ok = await voiceRef.current?.enableMicrophone();
    if (ok) {
      sendWs({ type: 'seat:take', seatIndex, isMuted: false });
      setTimeout(() => {
        voiceRef.current?.resetAllPeers(membersRef.current, user.id, true);
      }, 200);
    } else {
      sendWs({ type: 'seat:take', seatIndex, isMuted: true });
      onNotify(`Seated on No.${seatIndex + 1} (muted). Tap the Mic button anytime to unmute.`);
    }
  };

  const handleLeaveSeat = () => {
    voiceRef.current?.setMuted(true);
    if (loopbackOn && voiceRef.current) {
      voiceRef.current.toggleLoopback();
      setLoopbackOn(false);
    }
    sendWs({ type: 'seat:leave' });
    setTimeout(() => {
      voiceRef.current?.resetAllPeers(membersRef.current, user.id, false);
    }, 200);
  };

  const handleToggleMute = async () => {
    voiceRef.current?.unlockAudioPlayback();
    if (!amSeated) return;
    const currentlyMuted = myMember?.isMuted ?? true;
    if (currentlyMuted) {
      const ok = await voiceRef.current?.enableMicrophone();
      if (!ok) return;
      voiceRef.current?.setMuted(false);
      sendWs({ type: 'voice:mute', isMuted: false });
      if (!voiceRef.current?.hasMicrophone()) return;
      voiceRef.current?.resetAllPeers(membersRef.current, user.id, true);
    } else {
      voiceRef.current?.setMuted(true);
      sendWs({ type: 'voice:mute', isMuted: true });
    }
  };

  const handleJoinOrToggleMic = () => {
    if (amSeated) {
      void handleToggleMute();
      return;
    }
    const currentSeats = Array.from(
      { length: room.maxSeats },
      (_, idx) => membersRef.current.find((m) => m.seatIndex === idx) || null
    );
    const openIdx = currentSeats.findIndex(
      (s, i) => s === null && (canControlRoom || (!stageLocked && !lockedSeats.includes(i)))
    );
    if (openIdx >= 0) {
      void handleTakeSeat(openIdx);
    } else {
      onNotify(stageLocked ? 'Stage is currently locked.' : 'No open mic seats available.');
    }
  };

  useEffect(() => {
    if (!controlsRef) return;
    controlsRef.current = {
      toggleMicMute: handleJoinOrToggleMic,
      toggleSpeakerMute: () => {
        voiceRef.current?.unlockAudioPlayback();
        musicRef.current?.unlock();
        onToggleSpeakerMute?.();
      },
    };
    return () => {
      if (controlsRef) controlsRef.current = null;
    };
  });

  const handleToggleLoopback = async () => {
    if (!voiceRef.current) return;
    if (!voiceRef.current.hasMicrophone()) {
      const ok = await voiceRef.current.enableMicrophone();
      if (!ok) return;
    }
    const active = voiceRef.current.toggleLoopback();
    setLoopbackOn(active);
    onNotify(active ? 'Mic monitor active — speak to hear yourself clearly' : 'Mic monitor turned off');
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    sendWs({ type: 'chat:send', text: chatText.trim() });
    setChatText('');
  };

  const handleShareRoom = () => {
    setShareModalOpen(true);
  };

  const handleCleanChatAction = async () => {
    if (canControlRoom) {
      try {
        await cleanRoomChatApi(effectiveRoom.id);
        onNotify('Room chat cleared for everyone.');
      } catch {
        sendWs({ type: 'room:clean-chat' });
      }
    } else {
      setLocalClearedBeforeTs(Date.now());
      onNotify('Room chat cleared for your view.');
    }
  };

  const handleToggleRoomMode = (nextMode: RoomMode) => {
    sendWs({ type: 'room:set-mode', roomMode: nextMode });
    setRoomOverride((prev) => ({ ...prev, roomMode: nextMode }));
    onNotify(nextMode === 'video' ? 'Video & Music mode enabled!' : 'Voice Room mode enabled.');
  };

  const sendReaction = (emoji: string) => {
    setReactionsOpen(false);
    setFloatingReaction(emoji);
    setTimeout(() => setFloatingReaction((cur) => (cur === emoji ? null : cur)), 1600);
    sendWs({ type: 'chat:send', text: `${emoji} Reacted in the room` });
  };

  const openMemberPersonalPage = async (member: RoomMember) => {
    setPersonalPageUser({
      id: member.userId,
      username: member.username,
      displayName: member.displayName,
      avatarUrl: member.avatarUrl,
      bio: '',
      role: member.role,
      vipTier: member.vipTier,
      agencyId: null,
      coins: member.userId === user.id ? user.coins : 0,
      xp: member.userId === user.id ? user.xp : 0,
      giftingXp: member.userId === user.id ? user.giftingXp : 0,
      gameXp: member.userId === user.id ? user.gameXp : 0,
      idLevel: member.idLevel ?? (member.userId === user.id ? user.idLevel : 1),
      giftingLevel: member.giftingLevel ?? (member.userId === user.id ? user.giftingLevel : 1),
      gameLevel: member.gameLevel ?? (member.userId === user.id ? user.gameLevel : 1),
      wins: member.userId === user.id ? user.wins : 0,
      giftsSentValue: member.userId === user.id ? user.giftsSentValue : 0,
      giftsReceivedValue: member.userId === user.id ? user.giftsReceivedValue : 0,
      decorations: member.decorations,
    });
    try {
      const res = await fetchPersonalPageApi(member.userId);
      setPersonalPageUser(res.user);
    } catch {
      // Keep fallback room member view
    }
  };

  const currentTrack = MUSIC_TRACKS.find((t) => t.id === music.trackId) || MUSIC_TRACKS[0];
  const effectiveRoom = roomOverride.id === room.id ? roomOverride : room;
  const seats = Array.from({ length: effectiveRoom.maxSeats }, (_, idx) => members.find((m) => m.seatIndex === idx) || null);
  const listeners = members.filter((m) => m.seatIndex === null);
  const hostMember = members.find((m) => m.isHost) || members[0];
  const shortRoomId = effectiveRoom.roomNumber || effectiveRoom.id.replace(/^lounge-/, '').slice(0, 8);
  const activeCoverUrl = effectiveRoom.coverUrl
    ? resolveRoomCoverUrl(effectiveRoom)
    : (hostMember?.avatarUrl || resolveRoomCoverUrl(effectiveRoom));
  const activeAnnouncement = effectiveRoom.announcement || "Welcome everyone! Let's chat and have fun together.";
  const activeRoomTheme = roomTheme || effectiveRoom.themeId || 'velvet_magenta';
  const activeRoomMode: RoomMode = effectiveRoom.roomMode === 'video' ? 'video' : 'voice';
  const activeRoomLevel = effectiveRoom.roomLevel ?? Math.max(1, Math.floor((effectiveRoom.roomTrophy ?? 0) / 5000) + 1);

  const giftTotalCoins = useMemo(() => {
    const fromMsgs = messages.reduce((sum, m) => sum + (m.type === 'gift' && m.giftCost ? m.giftCost : 0), 0);
    return user.coins + fromMsgs;
  }, [messages, user.coins]);

  const latestJoinInfo = useMemo(() => {
    if (entryEffect) {
      return {
        name: entryEffect.displayName,
        effectId: entryEffect.decorations?.entryEffect,
        vipTier: entryEffect.vipTier,
      };
    }
    const sysJoin = [...messages]
      .reverse()
      .find((m) => m.type === 'system' && m.text.toLowerCase().includes('joined'));
    if (sysJoin) {
      const foundMember = members.find((m) => m.userId === sysJoin.userId);
      const name = sysJoin.text.split(' joined')[0]?.trim();
      if (name) {
        return {
          name,
          effectId: foundMember?.decorations?.entryEffect,
          vipTier: foundMember?.vipTier,
        };
      }
    }
    const fallback = members[members.length - 1];
    return {
      name: fallback?.displayName || user.displayName,
      effectId: fallback?.decorations?.entryEffect || user.decorations?.entryEffect,
      vipTier: fallback?.vipTier || user.vipTier,
    };
  }, [entryEffect, messages, members, user.displayName, user.decorations?.entryEffect, user.vipTier]);

  const latestEntryCfg = getEntryEffectConfig(latestJoinInfo.effectId, latestJoinInfo.vipTier);
  const entryBannerCfg = entryEffect
    ? getEntryEffectConfig(entryEffect.decorations?.entryEffect, entryEffect.vipTier)
    : null;

  const filteredMessages = useMemo(() => {
    return messages
      .filter((msg) => !blockedUserIds.includes(msg.userId))
      .filter((msg) => {
        if (localClearedBeforeTs <= 0) return true;
        const ts = new Date(msg.createdAt).getTime();
        return Number.isNaN(ts) || ts >= localClearedBeforeTs;
      })
      .filter((msg) => {
        if (feedFilter === 'chat') return msg.type === 'chat';
        if (feedFilter === 'gift') return msg.type === 'gift';
        return true;
      });
  }, [messages, blockedUserIds, feedFilter, localClearedBeforeTs]);

  const isCinemaMode = Boolean(music.youtubeVideoId);

  return (
    <div
      className={`relative h-full min-h-0 w-full overflow-hidden text-white flex flex-col pt-safe transition-colors duration-500 ${
        isCinemaMode ? 'bg-[#190305]' : getRoomThemeBgClass(activeRoomTheme)
      }`}
    >
      {/* Theater Curtain Backdrop when YouTube Cinema Mode is active, otherwise normal room theme */}
      {isCinemaMode ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, rgba(165,24,30,0.42) 0px, rgba(84,8,12,0.28) 14px, rgba(22,2,4,0.45) 28px), linear-gradient(180deg, #6E1016 0%, #3E070A 22%, #190305 58%, #100203 100%)',
          }}
        >
          {/* Scalloped stage valence glow at very top */}
          <div className="h-24 w-full bg-gradient-to-b from-[#8A141C]/85 via-[#4E090D]/55 to-transparent" />
        </div>
      ) : (
        <>
          <RoomThemeBackdrop
            themeId={activeRoomTheme}
            customBgUrl={room.customBgUrl}
            coverUrl={effectiveRoom.coverUrl || resolveRoomCoverUrl(effectiveRoom)}
          />
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-20"
            preserveAspectRatio="none"
            viewBox="0 0 400 800"
          >
            <polygon points="0,120 140,40 190,210 0,280" fill="#A855F7" opacity="0.25" />
            <polygon points="400,260 250,340 400,480" fill="#EC4899" opacity="0.22" />
            <polygon points="0,560 190,460 140,800 0,800" fill="#6366F1" opacity="0.25" />
            <polygon points="210,590 400,520 400,800 180,800" fill="#3B0764" opacity="0.45" />
            <rect x="42" y="195" width="7" height="7" rx="1" fill="#FDE047" opacity="0.45" />
            <rect x="330" y="160" width="8" height="8" rx="1" fill="#C084FC" opacity="0.4" />
            <rect x="285" y="450" width="7" height="7" rx="1" fill="#F472B6" opacity="0.45" />
            <rect x="65" y="520" width="6" height="6" rx="1" fill="#38BDF8" opacity="0.4" />
          </svg>
        </>
      )}

      {/* Main Centered Room Stage */}
      <div className="relative z-10 flex-1 min-h-0 w-full max-w-[560px] mx-auto px-3 sm:px-5 pt-1.5 pb-0 flex flex-col gap-1 overflow-hidden">
        {/* TOP SECTION: Room Header + YouTube Stage / Seat Grid */}
        <div className={`${isCinemaMode ? 'space-y-1' : 'space-y-1.5'} shrink-0`}>
          {isCinemaMode ? (
            /* Sleek single-row Cinema Header matching reference screenshot (all extra actions remain 1 tap away inside Tools) */
            <div className="flex items-center justify-between gap-2 pb-0.5">
              <button
                type="button"
                onClick={() => setRoomProfileOpen(true)}
                aria-label="Open room profile and members"
                className="flex-1 min-w-0 flex items-center gap-2 text-left group"
              >
                <img
                  src={activeCoverUrl}
                  alt={effectiveRoom.name}
                  referrerPolicy="no-referrer"
                  onError={(e) => handleImageFallbackError(e, getRoomCoverFallback(effectiveRoom.themeId))}
                  className="w-8 h-8 rounded-lg object-cover border border-[#F3CF65]/55 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                      {effectiveRoom.name}
                    </span>
                    {effectiveRoom.superMicEnabled && (
                      <span className="px-1 rounded bg-[#D4AF37]/25 border border-[#FDE047]/60 text-[8px] font-extrabold text-[#FEF08A] shrink-0">
                        SM
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-white/75 font-mono-num truncate">
                    <span className="truncate">ID:{shortRoomId}</span>
                    <span className="shrink-0">· {members.length}</span>
                    <span className="shrink-0 text-[#FDE047] font-bold">· Lv.{activeRoomLevel}</span>
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setWealthDrawerOpen(true)}
                  title={`Room Trophy: ${formatCompactCoins(giftTotalCoins)}`}
                  aria-label="Room trophy and contributors"
                  className="w-8 h-8 rounded-full bg-black/35 border border-[#F3CF65]/45 flex items-center justify-center text-[#F3CF65] hover:border-[#F3CF65] shrink-0"
                >
                  <Trophy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setToolsModalOpen(true)}
                  title="Room Tools (Music, Store, Gallery, Effects, Chat ON/OFF, Theme, Items, Clean Chat, Activity)"
                  aria-label="Open room tools"
                  className="w-8 h-8 rounded-full bg-black/35 border border-white/25 flex items-center justify-center text-white/90 hover:border-[#F3CF65] shrink-0"
                >
                  <Wrench className="w-4 h-4" />
                </button>
                {canControlRoom && (
                  <button
                    type="button"
                    onClick={() => setRoomSettingsOpen(true)}
                    title="Room Settings"
                    aria-label="Open full room settings"
                    className="w-8 h-8 rounded-full bg-black/35 border border-white/25 flex items-center justify-center text-white/90 hover:border-[#F3CF65] shrink-0"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleShareRoom}
                  title="Share voice room"
                  aria-label="Share voice room"
                  className="w-8 h-8 rounded-full bg-black/35 border border-white/25 flex items-center justify-center text-white/90 hover:border-[#F3CF65] shrink-0"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setExitPromptOpen(true)}
                  title="Minimize or leave voice room"
                  aria-label="Room exit or minimize options"
                  className="w-8 h-8 rounded-full bg-black/35 border border-white/25 flex items-center justify-center text-white hover:bg-rose-600/70 shrink-0"
                >
                  <X className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            </div>
          ) : (
            <>
          {/* Row 1: Room Cover Pill (opens Profile/Member sheet) + Minimize, Share & Close Actions */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setRoomProfileOpen(true)}
              aria-label="Open room profile and members"
              className="flex-1 min-w-0 flex items-center gap-2 pl-1 pr-3 py-1 rounded-2xl bg-[#1A083E]/82 border border-[#A855F7]/50 backdrop-blur-md shadow-lg text-left hover:border-[#F3CF65] transition-colors"
            >
              <img
                src={activeCoverUrl}
                alt={effectiveRoom.name}
                referrerPolicy="no-referrer"
                onError={(e) => handleImageFallbackError(e, getRoomCoverFallback(effectiveRoom.themeId))}
                className="w-9 h-9 rounded-xl object-cover border border-[#F3CF65]/60 shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1 min-w-0">
                  <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                    {effectiveRoom.name}
                  </span>
                </div>
                <div className="text-[10px] sm:text-[11px] font-mono-num text-[#D8B4FE] truncate">
                  ID:{shortRoomId}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Minimize Room Circle (keeps voice, mic & music live in floating bar) */}
              <button
                type="button"
                onClick={() => {
                  setExitPromptOpen(false);
                  onMinimizeRoom();
                }}
                title="Minimize room (keep voice & music live)"
                aria-label="Minimize voice room"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-[#38BDF8]/30 via-[#6366F1]/45 to-[#C084FC]/45 border-[1.5px] border-[#67E8F9]/85 shadow-[0_0_12px_rgba(56,189,248,0.3)] flex items-center justify-center text-[#67E8F9] hover:scale-105 transition-transform shrink-0"
              >
                <Minimize2 className="w-4 h-4 shrink-0" />
              </button>

              {/* Gallery Button */}
              <button
                type="button"
                onClick={() => setRoomGalleryOpen(true)}
                title="Room Owner Phone Galleries (VIP & SVIP)"
                aria-label="Open room galleries"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-[#D4AF37]/45 via-[#F59E0B]/40 to-[#EC4899]/45 border-[1.5px] border-[#F3CF65]/85 shadow-[0_0_12px_rgba(243,207,101,0.35)] flex items-center justify-center text-[#F3CF65] hover:scale-105 transition-transform shrink-0"
              >
                <Crown className="w-4 h-4" />
              </button>

              {/* Share Room Circle */}
              <button
                type="button"
                onClick={handleShareRoom}
                title="Share voice room"
                aria-label="Share voice room"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-[#A855F7]/45 to-[#EC4899]/40 border-[1.5px] border-[#E879F9]/85 shadow-[0_0_12px_rgba(217,70,239,0.35)] flex items-center justify-center text-[#FDE047] hover:scale-105 transition-transform shrink-0"
              >
                <Share2 className="w-4 h-4" />
              </button>

              {/* Close / Exit Room Circle */}
              <button
                type="button"
                onClick={() => setExitPromptOpen(true)}
                title="Minimize or leave voice room"
                aria-label="Room exit or minimize options"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-[#EC4899]/40 to-[#6366F1]/45 border-[1.5px] border-[#F472B6]/85 shadow-[0_0_12px_rgba(244,114,182,0.35)] flex items-center justify-center text-white hover:scale-105 transition-transform shrink-0"
              >
                <X className="w-5 h-5 stroke-[2.5]" />
              </button>
            </div>
          </div>

          {/* Row 2: Trophy Wealth Pill + Room Level + Host Avatar & Live Room Controls */}
          <div className="flex items-center justify-between gap-1.5 flex-wrap sm:flex-nowrap">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => setWealthDrawerOpen(true)}
                className="min-h-[30px] px-2.5 py-0.5 rounded-full bg-[#1C0B3C]/75 border border-[#D4AF37]/50 inline-flex items-center gap-1 text-[11px] font-semibold text-white hover:border-[#F3CF65] transition-colors shrink-0"
              >
                <Trophy className="w-3.5 h-3.5 text-[#F3CF65] shrink-0" />
                <span className="font-mono-num">{formatCompactCoins(giftTotalCoins)}</span>
              </button>
              <span
                className="min-h-[26px] px-2 py-0.5 rounded-full bg-gradient-to-r from-[#7C3AED]/70 to-[#EC4899]/60 border border-[#FDE047]/45 inline-flex items-center gap-1 text-[10px] font-extrabold text-[#FDE047] shrink-0"
                title="Room Level"
              >
                Lv.{activeRoomLevel}
              </span>
              {effectiveRoom.superMicEnabled && (
                <span className="min-h-[24px] px-1.5 rounded-full bg-[#D4AF37]/25 border border-[#FDE047]/60 text-[9px] font-extrabold text-[#FEF08A] shrink-0">
                  SUPER MIC
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {hostMember && (
                <button
                  type="button"
                  onClick={() => void openMemberPersonalPage(hostMember)}
                  className="rounded-full shrink-0"
                  title={`Host Personal Page: ${hostMember.displayName}`}
                >
                  <AvatarWithFrame
                    avatarUrl={hostMember.avatarUrl}
                    displayName={hostMember.displayName}
                    frameId={hostMember.decorations?.frame}
                    frameMeta={hostMember.activeFrameMeta}
                    size="xs"
                    showBadgeCrest={false}
                  />
                </button>
              )}
              {canCustomizeTheme && (
                <button
                  type="button"
                  onClick={() => setThemeStudioOpen(true)}
                  title="Lounge Themes & Animated Velvet"
                  aria-label="Open lounge theme and velvet studio"
                  className="w-9 h-9 rounded-full bg-[#240F4A]/85 border border-[#D4AF37]/60 flex items-center justify-center text-[#F3CF65] hover:border-[#F3CF65] transition-colors shrink-0"
                >
                  <Palette className="w-4 h-4" />
                </button>
              )}
              {canControlRoom && (
                <button
                  type="button"
                  onClick={() => setRoomSettingsOpen(true)}
                  title="Room Setting"
                  aria-label="Open full room settings"
                  className="w-9 h-9 rounded-full bg-[#240F4A]/85 border border-[#C084FC]/60 flex items-center justify-center text-[#E9D5FF] hover:border-[#F3CF65] transition-colors shrink-0"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowRoomChat((v) => !v)}
                title={showRoomChat ? 'Hide Room Chat' : 'Show Room Chat'}
                aria-label={showRoomChat ? 'Hide room chat' : 'Show room chat'}
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                  showRoomChat
                    ? 'bg-[#240F4A]/85 border-emerald-400/60 text-emerald-300'
                    : 'bg-[#1C0D38]/60 border-white/20 text-white/40'
                }`}
              >
                <MessageCircle className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setToolsModalOpen(true)}
                title="Room Tools (Music, Store, Effects, My Items, Clean Chat, Activity)"
                aria-label="Open room tools"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#240F4A]/85 border border-[#C084FC]/60 flex items-center justify-center text-[#F3CF65] hover:border-[#F3CF65] transition-colors shrink-0"
              >
                <Wrench className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowGiftEffects((v) => !v)}
                title={showGiftEffects ? 'Gift & Entry Effects: ON (Tap OFF)' : 'Gift & Entry Effects: OFF (Tap ON)'}
                aria-label="Toggle gift and entry effects"
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                  showGiftEffects
                    ? 'bg-[#240F4A]/85 border-[#D4AF37]/60 text-[#F3CF65] shadow-[0_0_10px_rgba(212,175,55,0.3)]'
                    : 'bg-[#1C0D38]/60 border-white/20 text-white/40'
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setRoomProfileOpen(true)}
                aria-label="Room members and profile"
                className="w-9 h-9 rounded-full bg-[#240F4A]/85 border border-[#D4AF37]/60 flex flex-col items-center justify-center leading-none text-white hover:border-[#F3CF65] transition-colors"
              >
                <span className="flex items-end gap-[1.5px] h-2 mb-0.5" aria-hidden="true">
                  <span className="w-[2px] h-1.5 bg-white/90 rounded-full" />
                  <span className="w-[2px] h-2 bg-white rounded-full" />
                  <span className="w-[2px] h-1 bg-white/80 rounded-full" />
                </span>
                <span className="text-[10px] font-mono-num font-bold">{members.length}</span>
              </button>
            </div>
          </div>
            </>
          )}

          {/* Slim Running Winner Ticker Strip right under Room Name (highlights big winners) */}
          {recentRoomWins.length > 0 && (() => {
            const tickerItems = recentRoomWins.flatMap((ev) => {
              const list =
                ev.winners && ev.winners.length > 0
                  ? ev.winners.slice(0, 2)
                  : [{ displayName: ev.winnerName, avatarUrl: ev.winnerAvatar, payout: ev.payout }];
              return list.map((w, idx) => ({
                key: `${ev.id}-${idx}`,
                displayName: w.displayName,
                avatarUrl: w.avatarUrl || ev.winnerAvatar || AVATAR_OPTIONS[0].url,
                payout: w.payout,
                gameName: ev.gameName,
                isBig: w.payout >= 50_000,
              }));
            });
            const renderItems = (prefix: string) =>
              tickerItems.map((item) => (
                <span
                  key={`${prefix}-${item.key}`}
                  className="inline-flex items-center gap-1 mr-5 shrink-0"
                >
                  <img
                    src={item.avatarUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className={`w-3.5 h-3.5 rounded-full object-cover border shrink-0 ${
                      item.isBig ? 'border-[#FEF08A]' : 'border-white/40'
                    }`}
                  />
                  <span className={`font-bold ${item.isBig ? 'text-[#FEF08A]' : 'text-white'}`}>
                    {item.isBig ? '👑 ' : ''}{item.displayName}
                  </span>
                  <span className="text-white/75">won</span>
                  <span
                    className={`px-1 rounded-full font-mono-num font-extrabold text-[9px] leading-tight ${
                      item.isBig
                        ? 'bg-[#FDE047]/25 text-[#FEF08A] border border-[#FDE047]/60'
                        : 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                    }`}
                  >
                    +{formatCompactCoins(item.payout)}
                  </span>
                  <span className="text-white/70">in</span>
                  <span className="font-semibold text-[#E9D5FF]">{item.gameName}</span>
                </span>
              ));
            return (
              <div className="relative h-[26px] rounded-full bg-gradient-to-r from-[#064E3B]/90 via-[#047857]/85 to-[#92400E]/85 border border-[#FDE047]/70 overflow-hidden flex items-center backdrop-blur-md shadow-[0_4px_14px_rgba(5,150,105,0.38)]">
                <div className="shrink-0 h-full pl-2 pr-1.5 z-10 bg-gradient-to-r from-[#064E3B] via-[#064E3B]/95 to-transparent flex items-center gap-1 text-[11px]">
                  <span aria-hidden="true">🏆</span>
                </div>
                <div className="flex-1 min-w-0 overflow-hidden">
                  <div className="animate-room-win-marquee text-[10.5px] sm:text-[11px] leading-none">
                    {renderItems('a')}
                    {renderItems('b')}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Synchronized Music Mini Bar (hidden in Cinema Mode because YouTubeRoomPlayer renders its own 4-icon theater strip) */}
          {isCinemaMode ? null : (music.isPlaying || music.youtubeVideoId) ? (
            <div className="rounded-xl bg-[#1A0B38]/80 border border-[#D4AF37]/35 px-2.5 py-1 flex items-center justify-between gap-2 backdrop-blur-sm">
              <button
                type="button"
                onClick={() => setMusicDrawerOpen(true)}
                className="flex items-center gap-2 min-w-0 text-left flex-1"
              >
                <Music2 className="w-3.5 h-3.5 text-[#F3CF65] shrink-0" />
                <span className="text-[11px] font-semibold text-white truncate">
                  {music.customTitle || currentTrack.title}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMusicSourceTab('youtube');
                  setMusicDrawerOpen(true);
                }}
                className="min-h-[26px] px-2 rounded-lg bg-rose-500/25 border border-rose-400/50 text-[10px] font-bold text-rose-200 inline-flex items-center gap-1 shrink-0"
              >
                <Youtube className="w-3 h-3" />
                YT Studio
              </button>
              <button
                type="button"
                onClick={() => {
                  musicRef.current?.unlock();
                  sendWs({ type: 'music:control', action: music.isPlaying ? 'pause' : 'play' });
                }}
                aria-label={music.isPlaying ? 'Pause room music' : 'Play room music'}
                className="w-7 h-7 rounded-full bg-[#D4AF37] text-[#09080D] flex items-center justify-center shrink-0"
              >
                {music.isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
              </button>
            </div>
          ) : (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setMusicSourceTab('youtube');
                  setMusicDrawerOpen(true);
                }}
                className="min-h-[26px] px-2.5 rounded-full bg-[#1C0B3C]/80 border border-rose-400/45 text-[10px] font-bold text-rose-200 inline-flex items-center gap-1 hover:border-rose-300"
              >
                <Youtube className="w-3 h-3 text-rose-400" />
                YouTube Studio
              </button>
            </div>
          )}

          {/* Video/Music Room Prompt when Video Mode is active without a selected YouTube video */}
          {activeRoomMode === 'video' && !music.youtubeVideoId && (
            <button
              type="button"
              onClick={() => {
                setMusicSourceTab('youtube');
                setMusicDrawerOpen(true);
              }}
              className="w-full min-h-[54px] rounded-2xl bg-gradient-to-r from-[#2D0D46]/90 via-[#1E0938]/90 to-[#420F34]/90 border border-rose-400/50 px-3.5 py-2 flex items-center justify-between gap-2 text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-rose-500/25 flex items-center justify-center shrink-0">
                  <Youtube className="w-5 h-5 text-rose-400" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-white truncate">Video &amp; Music Stage Ready</div>
                  <div className="text-[10px] text-rose-200 truncate">
                    Tap to select a YouTube video or music — everyone watches &amp; talks together!
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-rose-500 text-white text-[10px] font-bold shrink-0">
                Select
              </span>
            </button>
          )}

          {/* Synchronized YouTube Cinema Stage (full-bleed 16:9 widescreen + 4-button theater strip + red scrubber overlay) */}
          {music.youtubeVideoId && (
            <YouTubeRoomPlayer
              music={music}
              volume={speakerMuted ? 0 : musicVol}
              cinemaMode
              speakerMuted={speakerMuted}
              onToggleSpeakerMute={() => {
                voiceRef.current?.unlockAudioPlayback();
                musicRef.current?.unlock();
                onToggleSpeakerMute?.();
              }}
              onSyncPlayState={(playing, positionSec) => {
                sendWs({
                  type: 'music:control',
                  action: playing ? 'play' : 'pause',
                  positionSec,
                });
              }}
              onSeek={(positionSec) => {
                sendWs({
                  type: 'music:control',
                  action: 'seek',
                  positionSec,
                });
              }}
              onOpenStudio={() => {
                setMusicSourceTab('youtube');
                setMusicDrawerOpen(true);
              }}
              onCloseVideo={() => {
                sendWs({ type: 'music:control', action: 'stop-youtube' });
              }}
            />
          )}

          {/* Live PK Battle Scoreboard */}
          {pkBattle && (
            <RoomPkBattleBar
              pk={pkBattle}
              canModerate={canControlRoom}
              onEnd={() => {
                void endRoomPkApi(effectiveRoom.id)
                  .then((res) => onPkUpdated?.(res.pkBattle))
                  .catch((err) => onNotify(err instanceof Error ? err.message : 'Unable to end PK.'));
              }}
            />
          )}

          {/* Active Lucky Bag Banner */}
          <RoomLuckyBagBanner
            bags={luckyBags}
            currentUserId={user.id}
            onOpen={() => setLuckyBagModalOpen(true)}
          />

          {/* Animated VIP / Custom Entry Effect Arrival Banner */}
          {showGiftEffects && entryEffect && entryBannerCfg && entryBannerCfg.id !== 'classic' && (
            <div className={`px-3 py-2 rounded-2xl flex items-center justify-between gap-2.5 animate-pulse ${entryBannerCfg.bannerClass}`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <AvatarWithFrame
                  avatarUrl={entryEffect.avatarUrl}
                  displayName={entryEffect.displayName}
                  frameId={entryEffect.decorations?.frame}
                  frameMeta={members.find((m) => m.userId === entryEffect.userId)?.activeFrameMeta}
                  size="xs"
                />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold tracking-wider uppercase opacity-90 flex items-center gap-1">
                    <span>{entryBannerCfg.emoji}</span>
                    <span>{entryBannerCfg.title}</span>
                  </div>
                  <div className="text-xs sm:text-sm font-bold truncate">
                    {entryEffect.displayName} entered the lounge!
                  </div>
                </div>
              </div>
              {onDismissEntryEffect && (
                <button
                  type="button"
                  onClick={onDismissEntryEffect}
                  aria-label="Dismiss entry banner"
                  className="w-7 h-7 rounded-full bg-black/30 flex items-center justify-center shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Row 3: Plush Crimson Velvet Cinema Armchairs when YouTube is active; standard circular mic grid otherwise */}
          {isCinemaMode ? (
            <CinemaMicSeats
              seats={seats}
              currentUserId={user.id}
              stageLocked={stageLocked}
              lockedSeats={lockedSeats}
              micLevel={micLevel}
              remoteSpeakingMap={remoteSpeakingMap}
              seatReceivedCoins={seatReceivedCoins}
              seatSentCoins={seatSentCoins}
              seatGiftBursts={seatGiftBursts}
              seatVideoCoinFlashes={seatVideoCoinFlashes}
              showGiftEffects={showGiftEffects || Object.keys(seatGiftBursts).length > 0}
              canControlRoom={canControlRoom}
              onEmptySeatClick={(idx, isSeatLocked) => {
                if (canControlRoom && isSeatLocked) {
                  setSelectedSeatInfo({ seatIndex: idx, member: null });
                  return;
                }
                if (isSeatLocked) {
                  onNotify(`Seat No.${idx + 1} is locked.`);
                  return;
                }
                void handleTakeSeat(idx);
              }}
              onOccupiedSeatClick={(idx, member) => {
                setSelectedSeatInfo({ seatIndex: idx, member });
              }}
            />
          ) : (
          <div
            className={
              effectiveRoom.maxSeats === 9
                ? 'grid grid-cols-3 gap-x-3 gap-y-2.5 pt-1'
                : effectiveRoom.maxSeats > 9
                  ? 'grid grid-cols-6 gap-x-1.5 gap-y-1.5 sm:gap-x-3 sm:gap-y-2.5 pt-0.5'
                  : 'grid grid-cols-4 gap-2.5 pt-1'
            }
          >
            {seats.map((seatMember, idx) => {
              const isSeatLocked = stageLocked || lockedSeats.includes(idx);

              if (!seatMember) {
                return (
                  <div key={idx} className="flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => {
                        if (canControlRoom && isSeatLocked) {
                          setSelectedSeatInfo({ seatIndex: idx, member: null });
                          return;
                        }
                        if (isSeatLocked) {
                          onNotify(`Seat No.${idx + 1} is locked.`);
                          return;
                        }
                        void handleTakeSeat(idx);
                      }}
                      className={`${
                        music.youtubeVideoId && room.maxSeats > 8 ? 'w-8 h-8 sm:w-10 sm:h-10' : 'w-10 h-10 sm:w-11 sm:h-11'
                      } rounded-full bg-[#2A0E4D]/75 hover:bg-[#491982]/85 border-[1.5px] border-[#E9D5FF]/75 shadow-[0_3px_12px_rgba(12,3,28,0.6),inset_0_0_10px_rgba(192,132,252,0.22)] flex items-center justify-center transition-transform active:scale-95 relative`}
                      aria-label={isSeatLocked ? `Seat No.${idx + 1} locked` : `Take mic seat No.${idx + 1}`}
                    >
                      {isSeatLocked ? (
                        <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300" />
                      ) : (
                        <Mic className="w-4 h-4 text-[#C084FC] drop-shadow-[0_0_8px_rgba(192,132,252,0.75)]" />
                      )}
                    </button>
                    <span className="mt-0.5 text-[10px] font-medium text-white/90 truncate max-w-full leading-tight">
                      No.{idx + 1}
                    </span>
                  </div>
                );
              }

              const isMe = seatMember.userId === user.id;
              const speaking =
                (isMe && micLevel > 15 && !seatMember.isMuted) ||
                seatMember.isSpeaking ||
                remoteSpeakingMap[seatMember.userId];

              const seatCoinsValue = seatReceivedCoins[seatMember.userId] || 0;
              const seatGiftBurst = seatGiftBursts[seatMember.userId];
              const seatVideoFlash = seatVideoCoinFlashes[seatMember.userId];
              const isSmallPictureGift = Boolean(
                seatGiftBurst &&
                  ((seatGiftBurst.gift.thumbnailUrl && seatGiftBurst.gift.thumbnailUrl.trim() !== '') ||
                    (seatGiftBurst.gift.videoUrl && seatGiftBurst.gift.mediaType === 'image'))
              );

              return (
                <div key={seatMember.userId} className="flex flex-col items-center relative">
                  {/* Small Normal / Lucky Gift +Coins Animation floating above receiver's ID */}
                  {seatGiftBurst && (
                    <div
                      key={seatGiftBurst.seq}
                      className="pointer-events-none absolute -top-8 left-1/2 z-40 flex flex-col items-center animate-seat-gift"
                      aria-hidden="true"
                    >
                      {seatGiftBurst.totalCost > 0 && (
                        <span className="mb-0.5 px-1.5 py-[1px] rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FDE047] text-[#1A082E] text-[8px] font-black font-mono-num leading-none shadow-[0_2px_6px_rgba(253,224,71,0.7)] whitespace-nowrap">
                          +{formatCompactSeatCoins(seatGiftBurst.totalCost)}
                        </span>
                      )}
                      <div className="relative flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-[#F3CF65]/30 via-[#A855F7]/30 to-[#EC4899]/30 border border-[#F3CF65]/85 shadow-[0_0_12px_rgba(243,207,101,0.6)] backdrop-blur-[2px]">
                        {isSmallPictureGift ? (
                          <img
                            src={resolveGiftIconUrl(seatGiftBurst.gift)}
                            alt=""
                            onError={(e) => {
                              const target = e.currentTarget;
                              const fallback = getGiftFallbackThumbnail(seatGiftBurst.gift);
                              if (target.src !== fallback && !target.dataset.tried) {
                                target.dataset.tried = 'true';
                                target.src = fallback;
                              } else {
                                target.style.display = 'none';
                              }
                            }}
                            className={`w-6 h-6 ${
                              /\.(png|webp|gif)(?:$|[?#])|^data:image\/(png|webp|gif)/i.test(
                                resolveGiftIconUrl(seatGiftBurst.gift)
                              )
                                ? 'object-contain'
                                : 'rounded-full object-cover'
                            }`}
                          />
                        ) : (
                          <span className="text-base leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]">
                            {seatGiftBurst.gift.emoji}
                          </span>
                        )}
                        {seatGiftBurst.combo > 1 && (
                          <span className="absolute -top-1 -right-2 px-1 py-[1px] rounded-full bg-gradient-to-r from-[#EC4899] to-[#F59E0B] text-[8px] font-black text-white font-mono-num leading-none shadow ring-1 ring-white/60">
                            ×{seatGiftBurst.combo}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedSeatInfo({ seatIndex: idx, member: seatMember })}
                    className="relative transition-transform hover:scale-105"
                  >
                    <AvatarWithFrame
                      avatarUrl={seatMember.avatarUrl}
                      displayName={seatMember.displayName}
                      frameId={seatMember.decorations?.frame}
                      frameMeta={seatMember.activeFrameMeta}
                      micWaveId={seatMember.decorations?.micWave}
                      speaking={Boolean(speaking)}
                      size="sm"
                      showBadgeCrest={!seatMember.isHost}
                    />
                    {seatMember.isHost && (
                      <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 z-30 w-3.5 h-3.5 rounded-full bg-[#D4AF37] text-[#09080D] flex items-center justify-center shadow">
                        <Crown className="w-2.5 h-2.5" />
                      </span>
                    )}
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 z-30 w-3.5 h-3.5 rounded-full flex items-center justify-center border border-[#190B3A] ${
                        seatMember.isMuted ? 'bg-rose-600 text-white' : 'bg-emerald-400 text-[#09080D]'
                      }`}
                    >
                      {seatMember.isMuted ? <MicOff className="w-2 h-2" /> : <Mic className="w-2 h-2" />}
                    </span>
                  </button>
                  <div className="mt-0.5 flex items-center justify-center gap-0.5 max-w-full">
                    {seatMember.idLevel !== undefined && (
                      <LevelBadge type="id" level={seatMember.idLevel} size="xs" />
                    )}
                    <span className="text-[10px] font-semibold text-white truncate max-w-full leading-tight">
                      {seatMember.displayName}
                    </span>
                  </div>
                  <span
                    className={`mt-0.5 inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-full text-[9px] font-bold font-mono-num leading-none max-w-full transition-all ${
                      seatVideoFlash
                        ? 'bg-gradient-to-r from-[#F59E0B] to-[#D4AF37] border border-white/85 text-[#09080D] shadow-[0_0_12px_rgba(253,224,71,0.85)] scale-105'
                        : 'bg-black/55 border border-[#F3CF65]/45 text-[#F3CF65]'
                    }`}
                    title={`Received: ${seatCoinsValue.toLocaleString()} | Sent: ${(seatSentCoins[seatMember.userId] || 0).toLocaleString()}`}
                  >
                    <Coins className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate">
                      {formatCompactSeatCoins(seatCoinsValue)}
                      {seatVideoFlash ? ` (+${formatCompactSeatCoins(seatVideoFlash.amount)})` : ''}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
          )}
        </div>

        {/* Floating Reaction Burst */}
        {showGiftEffects && floatingReaction && (
          <div className="pointer-events-none fixed inset-x-0 bottom-44 z-30 flex justify-center animate-bounce">
            <div className="text-5xl drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)]">{floatingReaction}</div>
          </div>
        )}

        {/* MIDDLE-LOWER SECTION: Feed Tabs + Scrollable Feed (Notices + Messages) + Pinned Bottom Bar */}
        <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden pt-0.5">
          {/* Row 4A: Chevron + All / Chat / Gift Tabs */}
          <div className="flex items-center gap-5 px-1 shrink-0 pb-0.5">
            <button
              type="button"
              onClick={() => setFeedExpanded((v) => !v)}
              aria-label={feedExpanded ? 'Collapse chat feed' : 'Expand chat feed'}
              className="w-6 h-6 flex items-center justify-center text-white/90 hover:text-white"
            >
              {feedExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
            {[
              { id: 'all', label: 'All' },
              { id: 'chat', label: 'Chat' },
              { id: 'gift', label: 'Gift' },
            ].map((tab) => {
              const active = feedFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFeedFilter(tab.id as typeof feedFilter)}
                  className={`relative py-0.5 px-2 text-xs sm:text-sm transition-colors ${
                    active ? 'font-bold text-white' : 'font-medium text-white/65 hover:text-white'
                  }`}
                >
                  <span>{tab.label}</span>
                  {active && (
                    <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-5 h-[2px] rounded-full bg-white" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Scrollable Chat Feed Area + Floating Right Quick Icons */}
          <div className="relative flex-1 min-h-[72px] overflow-hidden">
            {showRoomChat ? (
            <div
              ref={feedListRef}
              className="h-full overflow-y-auto pr-11 space-y-1 pb-1.5"
            >
              {/* Welcome Notice Card (scrolls with feed so it NEVER covers bottom controls) */}
              <div className="rounded-xl bg-[#3A1B3C]/78 border border-white/10 px-2.5 py-1.5 backdrop-blur-sm">
                <p className="text-[11px] sm:text-xs font-medium text-[#F59E2D] leading-snug">
                  {activeAnnouncement}
                </p>
              </div>

              {/* Welcome Entry Pill (styled by latest joiner's VIP Entry theme) */}
              <div>
                <div className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] shadow-md max-w-full ${latestEntryCfg.pillClass}`}>
                  <span>{latestEntryCfg.emoji}</span>
                  <span className="truncate">
                    Welcome <strong className="font-bold">{latestJoinInfo.name}</strong> into the room
                  </span>
                </div>
              </div>

              {filteredMessages.slice(-30).map((msg) => {
                const senderMember = members.find((m) => m.userId === msg.userId);
                const matchedGift =
                  msg.type === 'gift' && msg.giftId
                    ? [...customGifts, ...builtInGifts].find((g) => g.id === msg.giftId)
                    : undefined;
                const bubbleStyle =
                  msg.type === 'gift'
                    ? 'bg-[#2C1457]/85 border border-[#D4AF37]/45 text-[#FDE68A]'
                    : msg.type === 'system'
                      ? 'bg-[#1D0F38]/65 text-[#D6CEE8]'
                      : getChatBubbleClass(msg.bubbleTheme || senderMember?.decorations?.chatBubble);

                if (msg.type === 'gift') {
                  return (
                    <button
                      key={msg.id}
                      type="button"
                      onClick={() => {
                        const fallbackGift: GiftItem = matchedGift || {
                          id: msg.giftId || msg.id,
                          name: 'Royal Gift',
                          category: 'exclusive',
                          cost: msg.giftCost || 0,
                          emoji: '🎁',
                          accent: 'gold',
                          description: msg.text,
                        };
                        if (isFullScreenGift(fallbackGift)) {
                          setReplayedGift({
                            senderName: msg.displayName,
                            receiverName: 'Lounge',
                            gift: fallbackGift,
                          });
                        } else {
                          setLiveGiftStrip({
                            seq: Date.now(),
                            senderName: msg.displayName,
                            receiverName: 'Lounge',
                            gift: fallbackGift,
                            combo: 1,
                            totalCost: fallbackGift.cost,
                          });
                          if (liveGiftStripTimerRef.current) window.clearTimeout(liveGiftStripTimerRef.current);
                          liveGiftStripTimerRef.current = window.setTimeout(() => setLiveGiftStrip(null), 3600);
                        }
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-xl text-[11px] flex items-center justify-between gap-2 transition-colors hover:border-[#F3CF65] active:scale-[0.99] ${bubbleStyle}`}
                      title={matchedGift && isFullScreenGift(matchedGift) ? 'Tap to watch full-screen gift show' : 'Tap to replay gift'}
                    >
                      <div className="min-w-0 break-words leading-snug">
                        <span className="inline-flex items-center gap-1 mr-1.5 align-middle">
                          <LevelBadge type="id" level={msg.senderIdLevel ?? 1} size="xs" />
                          <LevelBadge type="gift" level={msg.senderGiftingLevel ?? 1} size="xs" showLabel />
                        </span>
                        <span className="font-bold text-[#F3CF65] mr-1.5">{msg.displayName}:</span>
                        <span>{msg.text}</span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#F3CF65] shrink-0">
                        <Play className="w-3 h-3 fill-current" />
                        {matchedGift && isFullScreenGift(matchedGift) ? 'Watch' : 'Show'}
                      </span>
                    </button>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className={`px-2.5 py-1 rounded-xl text-[11px] flex items-start justify-between gap-2 ${bubbleStyle}`}
                  >
                    <div className="min-w-0 break-words leading-snug">
                      {msg.type === 'chat' && (
                        <span className="inline-flex items-center gap-1 mr-1.5 align-middle">
                          <LevelBadge type="id" level={msg.senderIdLevel ?? 1} size="xs" />
                          <LevelBadge type="gift" level={msg.senderGiftingLevel ?? 1} size="xs" showLabel />
                        </span>
                      )}
                      <span className="font-bold text-[#F3CF65] mr-1.5">{msg.displayName}:</span>
                      <span>{msg.text}</span>
                    </div>
                  {msg.type === 'chat' && msg.userId !== user.id && (
                    <div className="flex items-center gap-1 shrink-0 pt-0.5">
                      <button
                        type="button"
                        title={`Report ${msg.displayName}`}
                        aria-label={`Report ${msg.displayName}`}
                        onClick={async () => {
                          try {
                            await submitSafetyReportApi({
                              targetUserId: msg.userId,
                              targetName: msg.displayName,
                              reason: `Room chat report in ${room.name}: "${msg.text.slice(0, 120)}"`,
                            });
                            onNotify(`Reported ${msg.displayName} to moderation.`);
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Unable to submit report.');
                          }
                        }}
                        className="p-0.5 text-white/45 hover:text-amber-300"
                      >
                        <Flag className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title={`Block ${msg.displayName}`}
                        aria-label={`Block ${msg.displayName}`}
                        onClick={() => {
                          setBlockedUserIds((prev) => (prev.includes(msg.userId) ? prev : [...prev, msg.userId]));
                          onNotify(`Blocked messages from ${msg.displayName}.`);
                        }}
                        className="p-0.5 text-white/45 hover:text-rose-400"
                      >
                        <Ban className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
                );
              })}
            </div>
            ) : (
              <div className="h-full flex items-end pb-2 pr-11">
                <span className="text-[11px] text-white/55 px-2.5 py-1 rounded-full bg-black/35 border border-white/10">
                  Room chat hidden · Open Tools to show
                </span>
              </div>
            )}

            {/* Right-Side Floating Action Stack (Rocket, Games) positioned safely inside feed area */}
            <div className="absolute right-0 bottom-2 z-10 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setWealthDrawerOpen(true)}
                title="Room Rocket & Top Contributors"
                aria-label="Room boost and wealth"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#1C0D38]/90 border border-emerald-400/60 shadow-[0_0_12px_rgba(52,211,153,0.35)] flex items-center justify-center text-emerald-300 hover:scale-105 transition-transform"
              >
                <Rocket className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setInRoomGameView(game.type !== 'none' ? 'all_games' : 'picker');
                  setGamesDrawerOpen(true);
                }}
                title="Play room games"
                aria-label="Room games"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-[#6366F1]/80 to-[#EC4899]/80 border border-cyan-300/70 shadow-[0_0_12px_rgba(168,85,247,0.45)] flex items-center justify-center text-white hover:scale-105 transition-transform"
              >
                <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>
          </div>

          {/* Dedicated Pinned Footer: Composer + Quick Reactions + Bottom Action Bar */}
          <div
            className={`shrink-0 relative z-20 space-y-1.5 pt-1.5 pb-2 pb-safe ${
              isCinemaMode
                ? '-mx-3 sm:-mx-5 px-3 sm:px-5 bg-[#120204]/95 border-t border-white/10'
                : ''
            }`}
          >
          {/* Inline Chat Composer with One-Tap Unicode Emoji Picker */}
          {chatComposerOpen && (
            <div className="space-y-1.5">
              {chatEmojiOpen && (
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar bg-[#170933]/95 border border-[#D4AF37]/35 rounded-2xl px-2.5 py-1.5 shadow-xl">
                  {['😂','🤣','😍','❤️','😉','💃','🕺','🙏','👋','😭','😁','🔥','👑','🎉','👏','💎','🌹','🥳'].map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        setChatText((prev) => `${prev}${em}`.slice(0, 280));
                        chatInputRef.current?.focus();
                      }}
                      className="w-8 h-8 rounded-full hover:bg-white/15 text-lg flex items-center justify-center shrink-0 active:scale-125 transition-transform"
                      aria-label={`Insert ${em}`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}
              <form
                onSubmit={handleSendChat}
                className="flex items-center gap-1.5 bg-[#170933]/95 border border-[#D4AF37]/45 rounded-full px-2.5 py-1.5 shadow-xl"
              >
                <button
                  type="button"
                  onClick={() => setChatEmojiOpen((v) => !v)}
                  aria-label="Toggle emoji picker"
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-base shrink-0 transition-colors ${
                    chatEmojiOpen ? 'bg-[#D4AF37]/25 ring-1 ring-[#D4AF37]' : 'hover:bg-white/10'
                  }`}
                >
                  😊
                </button>
                <input
                  ref={chatInputRef}
                  type="text"
                  maxLength={280}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Say something to the room..."
                  className="flex-1 min-h-[38px] bg-transparent text-xs text-white placeholder-white/50 focus:outline-none px-1"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  className="w-9 h-9 rounded-full bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] flex items-center justify-center shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChatComposerOpen(false);
                    setChatEmojiOpen(false);
                  }}
                  aria-label="Close chat input"
                  className="w-8 h-8 rounded-full text-white/60 hover:text-white flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}

          {/* Quick Emoji Reaction Bar */}
          {reactionsOpen && (
            <div className="flex items-center justify-between gap-1 bg-[#1B0C3A]/95 border border-[#D4AF37]/45 rounded-full px-3 py-1.5 shadow-xl">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => sendReaction(emoji)}
                  className="w-9 h-9 rounded-full hover:bg-white/10 text-lg flex items-center justify-center transition-transform active:scale-125"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {/* Row 5: Android-Responsive Bottom Action Bar (Say hi.../Chat, Emoji, Speaker, Mic, Inbox, Activity, Gift) */}
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => setChatComposerOpen((prev) => !prev)}
              aria-label="Open room chat input"
              className={`min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-4 rounded-full border text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg flex-1 max-w-[120px] sm:max-w-[140px] justify-center sm:justify-start transition-colors ${
                isCinemaMode
                  ? 'bg-white/15 hover:bg-white/25 border-white/25 text-white'
                  : 'bg-[#3A08AA] hover:bg-[#4B14C9] border-white/40 text-white'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{isCinemaMode ? 'Say hi...' : 'Chat'}</span>
            </button>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {/* 1. Emoji / Reactions */}
              <button
                type="button"
                onClick={() => setReactionsOpen((v) => !v)}
                aria-label="Emoji reactions"
                className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-[#FDE047]/35 via-[#F472B6]/35 to-[#38BDF8]/35 border-[1.5px] border-[#FDE047]/80 flex items-center justify-center text-[#FDE047] hover:scale-105 transition-transform"
              >
                <Smile className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>

              {/* 2. Speaker ON/OFF */}
              <button
                type="button"
                onClick={() => {
                  voiceRef.current?.unlockAudioPlayback();
                  musicRef.current?.unlock();
                  onToggleSpeakerMute?.();
                }}
                aria-label={speakerMuted ? 'Speaker ON' : 'Speaker OFF'}
                className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full border-[1.5px] flex items-center justify-center hover:scale-105 transition-transform ${
                  speakerMuted
                    ? 'bg-rose-900/70 border-rose-400 text-rose-200'
                    : 'bg-gradient-to-br from-[#38BDF8]/35 to-[#A855F7]/40 border-[#67E8F9]/80 text-[#E0F2FE]'
                }`}
              >
                {speakerMuted ? <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" /> : <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />}
              </button>

              {/* 3. Microphone ON/OFF */}
              <button
                type="button"
                onClick={handleJoinOrToggleMic}
                aria-label={
                  !amSeated
                    ? 'Join open mic seat'
                    : myMember?.isMuted
                      ? 'Microphone ON'
                      : 'Microphone OFF'
                }
                className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full border-[1.5px] flex items-center justify-center hover:scale-105 transition-transform ${
                  !amSeated
                    ? 'bg-gradient-to-br from-[#38BDF8]/35 to-[#C084FC]/45 border-[#E9D5FF]/85 text-white'
                    : myMember?.isMuted
                      ? 'bg-rose-600/80 border-rose-300 text-white'
                      : 'bg-emerald-400 border-white text-[#09080D] shadow-[0_0_14px_rgba(52,211,153,0.65)]'
                }`}
              >
                {amSeated && myMember?.isMuted ? <MicOff className="w-4 h-4 sm:w-5 sm:h-5" /> : <Mic className="w-4 h-4 sm:w-5 sm:h-5" />}
              </button>

              {/* 4. Inbox */}
              <button
                type="button"
                onClick={() => {
                  if (onOpenInbox) onOpenInbox();
                  else setControlsDrawerOpen(true);
                }}
                aria-label="Open Inbox"
                className="relative w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-[#EC4899]/35 to-[#38BDF8]/35 border-[1.5px] border-[#F9A8D4]/80 flex items-center justify-center text-white hover:scale-105 transition-transform"
              >
                <Mail className="w-4 h-4" />
                {(listeners.length > 0 || stageLocked) && (
                  <span className="absolute top-0 right-0 w-2 h-2 rounded-full bg-rose-500 border border-[#190B3A]" />
                )}
              </button>

              {/* 5. Activity */}
              <button
                type="button"
                onClick={() => setActivitySheetOpen(true)}
                aria-label="Room Activity"
                className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-[#A855F7]/35 to-[#FBBF24]/30 border-[1.5px] border-[#C4B5FD]/80 flex items-center justify-center text-[#F3CF65] hover:scale-105 transition-transform"
              >
                <Activity className="w-4 h-4" />
              </button>

              {/* 6. Gift */}
              <button
                type="button"
                onClick={() => setShowGiftTray(true)}
                aria-label="Send Royal Gift"
                className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-gradient-to-br from-[#9333EA] to-[#D4AF37] border-[1.5px] border-[#FDE68A] shadow-[0_0_16px_rgba(212,175,55,0.5)] flex items-center justify-center text-white hover:scale-105 transition-transform"
              >
                <GiftIcon className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>
          </div>
          </div>
        </div>
      </div>

      {/* ================= INTERACTIVE DRAWERS & SHEETS ================= */}

      {/* 1. Seat Profile & Moderation Sheet */}
      {selectedSeatInfo && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setSelectedSeatInfo(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-[#160D2B] border border-[#D4AF37]/40 rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            {selectedSeatInfo.member ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarWithFrame
                      avatarUrl={selectedSeatInfo.member.avatarUrl}
                      displayName={selectedSeatInfo.member.displayName}
                      frameId={selectedSeatInfo.member.decorations?.frame}
                      frameMeta={selectedSeatInfo.member.activeFrameMeta}
                      micWaveId={selectedSeatInfo.member.decorations?.micWave}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                        {selectedSeatInfo.member.isHost && <Crown className="w-3.5 h-3.5 text-[#F3CF65]" />}
                        <span>{selectedSeatInfo.member.displayName}</span>
                      </div>
                      <div className="text-xs text-[#C4B5FD]">
                        Seat No.{selectedSeatInfo.seatIndex + 1} · {ROLE_LABELS[selectedSeatInfo.member.role]}
                        {selectedSeatInfo.member.vipTier !== 'none'
                          ? ` · ${selectedSeatInfo.member.vipTier.toUpperCase()}`
                          : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedSeatInfo(null)}
                    className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Live room coin totals for this seated member */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="px-3 py-2 rounded-xl bg-black/30 border border-[#F3CF65]/30 flex items-center justify-between text-xs">
                    <span className="text-[#C4B5FD]">Received</span>
                    <span className="font-mono-num font-bold text-[#F3CF65] inline-flex items-center gap-1">
                      <Coins className="w-3 h-3" />
                      {(seatReceivedCoins[selectedSeatInfo.member.userId] || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between text-xs">
                    <span className="text-[#C4B5FD]">Sent</span>
                    <span className="font-mono-num font-bold text-white inline-flex items-center gap-1">
                      <Coins className="w-3 h-3 text-[#C084FC]" />
                      {(seatSentCoins[selectedSeatInfo.member.userId] || 0).toLocaleString()}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const m = selectedSeatInfo.member!;
                    setSelectedSeatInfo(null);
                    void openMemberPersonalPage(m);
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-[#271748] hover:bg-[#382166] border border-[#D4AF37]/35 text-[#F3CF65] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Eye className="w-4 h-4" /> View Personal Page &amp; Decorations
                </button>

                <div className="grid grid-cols-2 gap-2">
                  {selectedSeatInfo.member.userId === user.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          void handleToggleMute();
                          setSelectedSeatInfo(null);
                        }}
                        className="min-h-[44px] rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        {myMember?.isMuted ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                        {myMember?.isMuted ? 'Unmute Mic' : 'Mute Mic'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleLeaveSeat();
                          setSelectedSeatInfo(null);
                        }}
                        className="min-h-[44px] rounded-xl bg-rose-900/70 border border-rose-500/40 text-rose-100 text-xs font-bold"
                      >
                        Step Down Mic
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setGiftTargetId(selectedSeatInfo.member!.userId);
                          setSelectedSeatInfo(null);
                          setShowGiftTray(true);
                        }}
                        className="min-h-[44px] rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        <GiftIcon className="w-4 h-4" />
                        Send Gift
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBlockedUserIds((p) =>
                            p.includes(selectedSeatInfo.member!.userId) ? p : [...p, selectedSeatInfo.member!.userId]
                          );
                          onNotify(`Blocked chat from ${selectedSeatInfo.member!.displayName}.`);
                          setSelectedSeatInfo(null);
                        }}
                        className="min-h-[44px] rounded-xl bg-white/10 text-xs font-semibold"
                      >
                        Block Chat
                      </button>
                    </>
                  )}
                </div>

                {canControlRoom && selectedSeatInfo.member.userId !== user.id && (
                  <div className="pt-2 border-t border-white/10 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        sendWs({
                          type: 'room:mod-mute',
                          targetUserId: selectedSeatInfo.member!.userId,
                          isMuted: !selectedSeatInfo.member!.isMuted,
                        });
                        setSelectedSeatInfo(null);
                      }}
                      className="min-h-[40px] rounded-xl bg-[#271748] text-xs font-semibold"
                    >
                      {selectedSeatInfo.member.isMuted ? 'Unmute' : 'Mute'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sendWs({ type: 'room:mod-unseat', targetUserId: selectedSeatInfo.member!.userId });
                        setSelectedSeatInfo(null);
                      }}
                      className="min-h-[40px] rounded-xl bg-amber-900/60 text-amber-200 text-xs font-semibold"
                    >
                      Unseat
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sendWs({ type: 'room:mod-kick', targetUserId: selectedSeatInfo.member!.userId });
                        setSelectedSeatInfo(null);
                      }}
                      className="min-h-[40px] rounded-xl bg-rose-900/70 text-rose-200 text-xs font-semibold"
                    >
                      Kick
                    </button>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-[#F3CF65]">
                    Seat No.{selectedSeatInfo.seatIndex + 1}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSelectedSeatInfo(null)}
                    className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      sendWs({ type: 'room:toggle-seat-lock', seatIndex: selectedSeatInfo.seatIndex });
                      setSelectedSeatInfo(null);
                    }}
                    className="min-h-[44px] rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    {lockedSeats.includes(selectedSeatInfo.seatIndex) ? (
                      <>
                        <Unlock className="w-4 h-4" /> Unlock Seat
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4" /> Lock Seat
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleTakeSeat(selectedSeatInfo.seatIndex);
                      setSelectedSeatInfo(null);
                    }}
                    className="min-h-[44px] rounded-xl bg-[#7C3AED] text-white text-xs font-bold"
                  >
                    Take Mic Seat
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 2. Send Royal Gift Drawer (CP Video Artworks + Custom Video + Lucky + Exclusive) */}
      {showGiftTray && (() => {
        const allTrayGifts = [...customGifts, ...builtInGifts];
        const visibleTrayGifts = allTrayGifts.filter((gift) => {
          if (giftFilter === 'all') return true;
          if (giftFilter === 'video') return Boolean(gift.creatorId || gift.videoUrl);
          return gift.category === giftFilter;
        });
        const activeTrayGift =
          visibleTrayGifts.find((g) => g.id === selectedGiftId) || visibleTrayGifts[0] || null;
        const availableCoins = Math.max(0, user.coins - pendingCoinSpend);
        const quantityOptions =
          activeTrayGift?.category === 'lucky' ? [1, 10, 66, 99] : [1, 5, 10, 99];

        const sendSelectedGift = (gift: GiftItem) => {
          const totalCost = gift.cost * giftQty;
          if (availableCoins < totalCost) {
            onNotify(`Need ${totalCost.toLocaleString()} Royal Coins for ${gift.name}.`);
            return;
          }
          setSelectedGiftId(gift.id);
          // Optimistically deduct for snappy rapid tapping; reconciled by server user:profile push
          setPendingCoinSpend((prev) => prev + totalCost);
          if (pendingSpendTimerRef.current) window.clearTimeout(pendingSpendTimerRef.current);
          pendingSpendTimerRef.current = window.setTimeout(() => setPendingCoinSpend(0), 2500);

          // Increment continuous-send combo badge on every tap AND activate external Combo button for all gifts
          const targetMember = members.find((m) => m.userId === giftTargetId);
          setComboState((prev) => {
            const sameCombo = prev && prev.giftId === gift.id && prev.receiverId === giftTargetId;
            return {
              giftId: gift.id,
              receiverId: giftTargetId,
              count: sameCombo ? prev.count + giftQty : giftQty,
              seq: Date.now() + Math.random(),
            };
          });
          if (comboTimerRef.current) window.clearTimeout(comboTimerRef.current);
          comboTimerRef.current = window.setTimeout(() => setComboState(null), progConfig.comboWindowMs);

          if (progConfig.comboEnabled) {
            setExternalCombo((prev) => {
              const sameCombo =
                prev && prev.gift.id === gift.id && prev.receiverId === giftTargetId;
              const nextCount = sameCombo ? prev.count + giftQty : giftQty;
              return {
                gift,
                receiverId: giftTargetId,
                receiverName: targetMember?.displayName || 'Member',
                quantity: giftQty,
                count: nextCount,
                expiresAt: Date.now() + progConfig.comboWindowMs,
                windowMs: progConfig.comboWindowMs,
                seq: Date.now() + Math.random(),
                milestoneHit: getComboMilestoneHit(nextCount, progConfig.comboMilestones),
              };
            });
          }

          sendWs({
            type: 'gift:send',
            giftId: gift.id,
            receiverId: giftTargetId,
            quantity: giftQty,
            requestId: crypto.randomUUID(),
          });
          // Close the tray cleanly after first send so the TikTok-style external Combo button is right in front of the user
          setShowGiftTray(false);
        };

        return (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/25 p-0 sm:p-4"
            onClick={() => setShowGiftTray(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg max-h-[60dvh] sm:max-h-[78dvh] flex flex-col bg-[#140A26]/95 border-t sm:border border-[#D4AF37]/40 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden backdrop-blur-xl"
            >
              {/* Top Bar: Tabs + Collapse Chevron */}
              <div className="px-4 pt-3 pb-2 flex items-center justify-between gap-2 border-b border-white/10">
                <div className="flex items-center gap-4 overflow-x-auto no-scrollbar">
                  {[
                    { id: 'classic', label: 'Gift' },
                    { id: 'cp', label: 'CP' },
                    { id: 'lucky', label: 'Lucky Gift' },
                    { id: 'exclusive', label: 'Exclusive' },
                    { id: 'vip', label: 'VIP 💎' },
                    { id: 'svip', label: 'SVIP 🦍' },
                    { id: 'video', label: 'Video 🎬' },
                    { id: 'all', label: 'All' },
                  ].map((tab) => {
                    const active = giftFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setGiftFilter(tab.id as typeof giftFilter)}
                        className={`relative py-1.5 text-xs sm:text-sm whitespace-nowrap shrink-0 transition-colors ${
                          active ? 'font-bold text-white' : 'font-medium text-white/55 hover:text-white'
                        }`}
                      >
                        <span>{tab.label}</span>
                        {active && (
                          <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-5 h-[2.5px] rounded-full bg-[#F3CF65]" />
                        )}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setShowGiftTray(false)}
                  aria-label="Close gift tray"
                  className="w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center shrink-0"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>

              {/* Recipient Selector & Create Video Gift CTA */}
              <div className="px-4 py-2.5 flex items-center gap-2 border-b border-white/5">
                <select
                  aria-label="Gift recipient"
                  value={giftTargetId}
                  onChange={(e) => setGiftTargetId(e.target.value)}
                  className="flex-1 min-w-0 min-h-[38px] px-3 rounded-xl bg-[#0B0617] border border-white/15 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                >
                  {members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      To: {m.displayName} {m.userId === user.id ? '(Self)' : ''}
                    </option>
                  ))}
                </select>
                {canManageGifts && (
                  <button
                    type="button"
                    onClick={() => setShowCreateGiftModal(true)}
                    className="min-h-[38px] px-3 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#EC4899] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Video Gift
                  </button>
                )}
              </div>

              {/* 4-Column Artwork Grid */}
              <div className="p-3.5 overflow-y-auto flex-1">
                {visibleTrayGifts.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#A89EC0] space-y-2">
                    <p>No custom video gifts uploaded yet.</p>
                    {canManageGifts && (
                      <button
                        type="button"
                        onClick={() => setShowCreateGiftModal(true)}
                        className="px-4 py-2 rounded-xl bg-[#7C3AED] text-white font-semibold"
                      >
                        Upload CP / Video Gift
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-2 sm:gap-2.5">
                    {visibleTrayGifts.map((gift) => {
                      const canDeleteGift = canManageGifts && !gift.isBuiltIn;
                      const isSelected = activeTrayGift?.id === gift.id;
                      const canAfford = availableCoins >= gift.cost * giftQty;
                      const isFullScreenItem = isFullScreenGift(gift);

                      return (
                        <div key={gift.id} className="gift-catalog-card relative group flex flex-col items-center">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedGiftId(gift.id);
                              if (comboState && comboState.giftId !== gift.id) {
                                setComboState(null);
                              }
                            }}
                            className="w-full flex flex-col items-center text-center transition-transform active:scale-95"
                            title={
                              isFullScreenItem
                                ? `Select ${gift.name} — Full-screen show`
                                : `Select ${gift.name} — Tap Send repeatedly`
                            }
                          >
                            <div
                              className={`relative w-full aspect-square rounded-xl overflow-hidden bg-[#1D0F39] flex items-center justify-center border-2 transition-all ${
                                isSelected
                                  ? 'border-[#F3CF65] shadow-[0_0_16px_rgba(243,207,101,0.5)]'
                                  : 'border-white/10 hover:border-[#D4AF37]/60'
                              } ${!canAfford ? 'opacity-50' : ''}`}
                            >
                              {(gift.thumbnailUrl && gift.thumbnailUrl.trim() !== '') || (gift.videoUrl && gift.videoUrl.trim() !== '' && gift.mediaType === 'image') ? (
                                <img
                                  src={resolveGiftIconUrl(gift)}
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
                                  className={`w-full h-full ${
                                    /\.(png|webp|gif)(?:$|[?#])|^data:image\/(png|webp|gif)/i.test(
                                      resolveGiftIconUrl(gift)
                                    )
                                      ? 'object-contain p-1 drop-shadow-[0_2px_8px_rgba(244,114,182,0.45)]'
                                      : 'object-cover'
                                  }`}
                                />
                              ) : gift.videoUrl && gift.videoUrl.trim() !== '' ? (
                                <>
                                  <video
                                    src={resolveGiftAnimationUrl(gift) || gift.videoUrl}
                                    muted
                                    playsInline
                                    preload="metadata"
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none';
                                    }}
                                    className="w-full h-full object-cover"
                                  />
                                  <span className="absolute inset-0 bg-black/25 flex items-center justify-center">
                                    <Play className="w-5 h-5 text-white fill-white/80 drop-shadow" />
                                  </span>
                                </>
                              ) : (
                                <span className={`gift-catalog-emoji text-3xl sm:text-4xl drop-shadow-[0_4px_10px_rgba(243,207,101,0.4)] ${gift.category === 'lucky' ? 'gift-catalog-lucky' : ''}`}>
                                  {gift.emoji}
                                </span>
                              )}

                              {isFullScreenItem && (
                                <span className="absolute top-1 left-1 px-1 py-0.5 rounded bg-black/65 text-[9px] font-bold text-[#F3CF65] leading-none">
                                  VID
                                </span>
                              )}
                            </div>

                            <div className="mt-1 text-[10px] text-white font-semibold truncate w-full leading-tight">
                              {gift.name}
                            </div>
                            <div className="flex items-center justify-center gap-1 text-[10px] font-mono-num text-[#F3CF65] font-bold mt-0.5">
                              <Coins className="w-2.5 h-2.5 shrink-0" />
                              <span>{gift.cost.toLocaleString()}</span>
                            </div>
                          </button>

                          {canDeleteGift && (
                            <button
                              type="button"
                              aria-label={`Delete ${gift.name}`}
                              onClick={async (e) => {
                                e.stopPropagation();
                                try {
                                  await deleteCustomGift(gift.id);
                                  setCustomGifts((prev) => prev.filter((g) => g.id !== gift.id));
                                  if (selectedGiftId === gift.id) setSelectedGiftId('');
                                  if (externalCombo?.gift.id === gift.id) setExternalCombo(null);
                                  onNotify(`Removed "${gift.name}".`);
                                } catch (err) {
                                  onNotify(err instanceof Error ? err.message : 'Unable to delete gift.');
                                }
                              }}
                              className="absolute top-1 right-1 p-1 rounded-md bg-black/70 text-rose-300 z-10"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bottom Bar: Live Balance + Combo Indicator + Qty Selector + Continuous Send Button */}
              <div className="px-4 py-3 bg-[#0D061A]/95 border-t border-white/10 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowGiftTray(false);
                    setWealthDrawerOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-mono-num font-bold text-[#F3CF65] hover:text-white shrink-0"
                >
                  <Coins className="w-4 h-4 text-[#F3CF65]" />
                  <span>{availableCoins.toLocaleString()}</span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  {comboState && activeTrayGift && comboState.giftId === activeTrayGift.id && (
                    <span
                      key={comboState.seq}
                      className="px-2 py-1 rounded-full bg-gradient-to-r from-[#EC4899] to-[#F59E0B] text-white text-xs font-black font-mono-num shadow-lg animate-gift-combo"
                    >
                      ×{comboState.count}
                    </span>
                  )}

                  <div className="inline-flex items-center rounded-full overflow-hidden border border-[#F3CF65]/60 bg-[#1F103B]">
                    <button
                      type="button"
                      onClick={() =>
                        setGiftQty((q) => {
                          const currentIndex = quantityOptions.indexOf(q);
                          return quantityOptions[(currentIndex + 1) % quantityOptions.length];
                        })
                      }
                      className="px-3 py-2 text-xs font-mono-num font-bold text-white hover:bg-white/10 inline-flex items-center gap-1"
                      title={
                        activeTrayGift?.category === 'lucky'
                          ? 'Lucky combos: x1, x10, x66, x99'
                          : 'Cycle gift quantity'
                      }
                      aria-label={`Gift quantity x${giftQty}; tap to choose ${quantityOptions.join(', ')}`}
                    >
                      <span>×{giftQty}</span>
                      <ChevronUp className="w-3 h-3 text-[#C4B5FD]" />
                    </button>
                    <button
                      type="button"
                      disabled={!activeTrayGift || availableCoins < activeTrayGift.cost * giftQty}
                      onClick={() => activeTrayGift && sendSelectedGift(activeTrayGift)}
                      className="px-5 py-2 bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] hover:brightness-110 active:scale-95 transition-transform text-white text-xs font-bold disabled:opacity-40 select-none"
                    >
                      Send
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 3. Music Lounge & YouTube DJ Sheet */}
      {musicDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setMusicDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-xl max-h-[86dvh] overflow-y-auto bg-[#160D2B] border border-[#7C3AED]/45 rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Music2 className="w-5 h-5 text-[#F3CF65] shrink-0" />
                <h3 className="font-display text-base font-bold text-[#F3CF65] truncate">Room Music DJ</h3>
              </div>
              <button
                type="button"
                onClick={() => setMusicDrawerOpen(false)}
                className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#0D071B] border border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    musicRef.current?.unlock();
                    sendWs({ type: 'music:control', action: music.isPlaying ? 'pause' : 'play' });
                  }}
                  aria-label={music.isPlaying ? 'Pause room music' : 'Play room music'}
                  className="w-11 h-11 rounded-xl bg-[#D4AF37] text-[#09080D] flex items-center justify-center shrink-0"
                >
                  {music.isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                </button>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{music.customTitle || currentTrack.title}</div>
                  <div className="text-[11px] text-[#C4B5FD] truncate">
                    {music.youtubeVideoId ? 'YouTube Synced' : `${currentTrack.artist} · ${music.controllerName}`}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={musicVol}
                  onChange={(e) => setMusicVol(Number(e.target.value))}
                  aria-label="Music playback volume"
                  className="w-20 accent-[#D4AF37]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0B0617] border border-white/10">
              <button
                type="button"
                onClick={() => setMusicSourceTab('studio')}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                  musicSourceTab === 'studio' ? 'bg-[#7C3AED] text-white' : 'text-[#B6ACC8]'
                }`}
              >
                <Music2 className="w-4 h-4" /> Studio &amp; Phone
              </button>
              <button
                type="button"
                onClick={() => setMusicSourceTab('youtube')}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                  musicSourceTab === 'youtube' ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8]'
                }`}
              >
                <Youtube className="w-4 h-4" /> YouTube Music
              </button>
            </div>

            {musicSourceTab === 'youtube' ? (
              <div className="space-y-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runYouTubeSongSearch(ytQuery, true);
                  }}
                  className="flex gap-2"
                >
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#8E83A8] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={ytQuery}
                      onChange={(e) => setYtQuery(e.target.value)}
                      placeholder="Type any song or artist name..."
                      className="w-full min-h-[42px] pl-9 pr-8 rounded-xl bg-[#0B0617] border border-[#A855F7]/35 focus:border-[#D4AF37] focus:outline-none text-xs text-white placeholder-[#9C92B6]"
                    />
                    {ytQuery && (
                      <button
                        type="button"
                        onClick={() => setYtQuery('')}
                        aria-label="Clear song search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9C92B6] hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={ytSearching || !ytQuery.trim()}
                    className="min-h-[42px] px-4 rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold disabled:opacity-55 shrink-0"
                  >
                    {ytSearching ? '...' : 'Search'}
                  </button>
                </form>

                {/* Quick Song & Singer Chips */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                  {[
                    'Pasoori',
                    'Sidhu Moose Wala',
                    'Nusrat Fateh Ali Khan',
                    'Arijit Singh',
                    'Diljit Dosanjh',
                    'Lofi Beats',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setYtQuery(preset);
                        void runYouTubeSongSearch(preset, true);
                      }}
                      className="px-2.5 py-1 rounded-full bg-[#241246] hover:bg-[#3A1C6E] border border-[#A855F7]/35 text-[11px] font-semibold text-[#FEF08A] whitespace-nowrap shrink-0"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                {ytSearching && ytResults.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#C4B5FD]">Searching songs...</div>
                ) : ytResults.length > 0 ? (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {ytStatsError && (
                      <p role="status" className="text-[10px] text-amber-200">{ytStatsError}</p>
                    )}
                    {ytResults.map((item) => {
                      const handlePlaySong = () => {
                        musicRef.current?.unlock();
                        sendWs({
                          type: 'music:control',
                          action: 'youtube',
                          videoId: item.videoId,
                          title: item.title,
                        });
                        setMusicDrawerOpen(false);
                        onNotify(`Playing "${item.title}" for the room!`);
                      };
                      return (
                        <div
                          key={item.videoId}
                          onClick={handlePlaySong}
                          className="p-2 rounded-xl bg-[#0B0617] hover:bg-[#190F33] border border-white/10 hover:border-[#D4AF37]/45 flex items-center gap-2.5 cursor-pointer transition-colors"
                        >
                          {item.thumbnail ? (
                            <img
                              src={item.thumbnail}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-16 h-10 rounded-lg object-cover shrink-0"
                            />
                          ) : (
                            <div className="w-16 h-10 rounded-lg bg-[#160D2B] border border-white/10 flex items-center justify-center shrink-0">
                              <Youtube className="w-4 h-4 text-rose-400" />
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-semibold text-white truncate">{item.title}</div>
                            <div className="text-[10px] text-[#C4B5FD] truncate">
                              {item.channel}{item.durationText ? ` · ${item.durationText}` : ''}
                            </div>
                            {item.statistics && (
                              <div className="text-[9px] text-[#F3CF65]/90 truncate">
                                Views {item.statistics.viewCount?.toLocaleString() ?? '—'} · Likes {item.statistics.likeCount?.toLocaleString() ?? '—'}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePlaySong();
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold shrink-0"
                          >
                            Play
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-5 text-center text-xs text-[#C4B5FD]/80">
                    Write any song or singer name above and matching songs will appear right here.
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {MUSIC_TRACKS.map((track) => {
                    const selected = !music.customUrl && !music.youtubeVideoId && music.trackId === track.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => {
                          musicRef.current?.unlock();
                          sendWs({ type: 'music:control', action: 'select', trackId: track.id });
                        }}
                        className={`p-2.5 rounded-xl border text-left ${
                          selected
                            ? 'bg-[#7C3AED]/35 border-[#D4AF37] text-white'
                            : 'bg-[#0B0617] border-white/10 text-[#C4B5FD]'
                        }`}
                      >
                        <div className="text-xs font-semibold truncate">{track.title}</div>
                        <div className="text-[10px] text-[#9C92B6] truncate">{track.genre}</div>
                      </button>
                    );
                  })}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,video/mp4"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setUploadingMusic(true);
                    try {
                      const uploaded = await uploadRoomMusic(room.id, file);
                      musicRef.current?.unlock();
                      sendWs({
                        type: 'music:control',
                        action: 'custom',
                        url: uploaded.url,
                        title: customTitle.trim() || uploaded.title,
                      });
                      setCustomTitle('');
                      onNotify(`Playing "${customTitle.trim() || uploaded.title}" for the room!`);
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Unable to upload audio track.');
                    } finally {
                      setUploadingMusic(false);
                    }
                  }}
                />

                <button
                  type="button"
                  disabled={uploadingMusic}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  {uploadingMusic ? 'Uploading...' : 'Choose Music from Phone / Gallery'}
                </button>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!customUrl.trim()) return;
                    musicRef.current?.unlock();
                    sendWs({
                      type: 'music:control',
                      action: 'custom',
                      url: customUrl.trim(),
                      title: customTitle.trim() || 'Room Audio Stream',
                    });
                    setCustomUrl('');
                    setCustomTitle('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="url"
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    placeholder="Direct MP3 stream URL (https://...)"
                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0B0617] border border-white/10 text-xs text-white"
                  />
                  <button type="submit" className="min-h-[40px] px-4 rounded-xl bg-[#7C3AED] text-xs font-bold">
                    Play
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. In-Room Bottom Game Sheet + LUCK 77 Stage Splash + Live Wheel (keeps room header & top mic seats visible above) */}
      {gamesDrawerOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/45"
          onClick={() => setGamesDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-[560px] ${
              inRoomGameView === 'greedylion' && game.type === 'none'
                ? 'h-[82dvh] sm:h-[84dvh]'
                : 'h-[72dvh] sm:h-[75dvh]'
            } flex flex-col bg-[#160830] border-t-2 border-x border-[#FACC15]/55 rounded-t-3xl overflow-hidden shadow-[0_-12px_45px_rgba(0,0,0,0.75)]`}
          >
            {inRoomGameView === 'baccarat' && game.type === 'none' ? (
              <div className="flex-1 min-h-0 flex flex-col p-1 sm:p-1.5 overflow-hidden bg-[#082414]">
                <BaccaratLiveGame
                  user={user}
                  onUserUpdated={onUserUpdated}
                  onNotify={onNotify}
                  inRoomMode
                  onBack={() => setInRoomGameView('picker')}
                  onOpenWallet={() => {
                    setGamesDrawerOpen(false);
                    setWealthDrawerOpen(true);
                  }}
                  onAnnounceWin={(summary) => sendWs({ type: 'chat:send', text: `🃏 ${summary}` })}
                />
              </div>
            ) : inRoomGameView === 'greedylion' && game.type === 'none' ? (
              <div className="flex-1 min-h-0 flex flex-col p-1 sm:p-1.5 overflow-hidden bg-[#1DA0D4]">
                <GreedyLionGame
                  user={user}
                  onUserUpdated={onUserUpdated}
                  onNotify={onNotify}
                  inRoomMode
                  onBack={() => setInRoomGameView('picker')}
                  onOpenWallet={() => {
                    setGamesDrawerOpen(false);
                    setWealthDrawerOpen(true);
                  }}
                  onAnnounceWin={(summary) => sendWs({ type: 'chat:send', text: `🦁 ${summary}` })}
                />
              </div>
            ) : inRoomGameView === 'dragontiger' && game.type === 'none' ? (
              <div className="flex-1 min-h-0 flex flex-col p-1.5 sm:p-2 overflow-hidden">
                <DragonTigerGame
                  coins={user.coins}
                  onBalanceChange={(nextCoins) => onUserUpdated({ ...user, coins: nextCoins })}
                  onExit={() => setInRoomGameView('picker')}
                />
              </div>
            ) : inRoomGameView === 'teenpatti' && game.type === 'none' ? (
              <div className="flex-1 min-h-0 overflow-y-auto">
                <TeenPattiLiveGame
                  user={user}
                  onUserUpdated={onUserUpdated}
                  onNotify={onNotify}
                  inRoomMode
                  onBack={() => setInRoomGameView('picker')}
                  onOpenWallet={() => {
                    setGamesDrawerOpen(false);
                    setWealthDrawerOpen(true);
                  }}
                  onAnnounceWin={(summary) => sendWs({ type: 'chat:send', text: `🃏 ${summary}` })}
                />
              </div>
            ) : inRoomGameView === 'bigeater' && game.type === 'none' ? (
              <div className="flex-1 min-h-0 overflow-y-auto">
                <BigEaterGame
                  user={user}
                  onUserUpdated={onUserUpdated}
                  onNotify={onNotify}
                  inRoomMode
                  onBack={() => setInRoomGameView('picker')}
                  onOpenWallet={() => {
                    setGamesDrawerOpen(false);
                    setWealthDrawerOpen(true);
                  }}
                  onAnnounceWin={(summary) => sendWs({ type: 'chat:send', text: `🍗 ${summary}` })}
                />
              </div>
            ) : inRoomGameView === 'bigeater_splash' && game.type === 'none' ? (
              <div className="relative flex-1 flex flex-col items-center justify-between p-6 bg-gradient-to-b from-[#DCFCE7] via-[#F0FDF4] to-[#FEF9C3] text-center overflow-hidden text-[#14532D]">
                <div className="w-full flex items-center justify-between z-10">
                  <button
                    type="button"
                    onClick={() => setInRoomGameView('picker')}
                    className="px-3 py-1.5 rounded-full bg-white/80 text-xs font-bold text-[#166534] shadow-sm"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setGamesDrawerOpen(false)}
                    aria-label="Close games"
                    className="w-8 h-8 rounded-full bg-white/80 flex items-center justify-center text-[#166534] shadow-sm"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="relative z-10 flex flex-col items-center space-y-3 my-auto">
                  <div className="text-4xl flex items-center gap-2 animate-bounce">
                    <span>🍅</span>
                    <span>🍗</span>
                    <span>🌽</span>
                  </div>
                  <div className="font-display text-4xl sm:text-5xl font-black tracking-wide bg-gradient-to-b from-[#4ADE80] via-[#16A34A] to-[#14532D] bg-clip-text text-transparent drop-shadow-sm">
                    Big Eater
                  </div>
                  <div className="text-xs font-bold text-[#15803D]">
                    Connecting to game server...
                  </div>
                </div>

                <div className="w-full max-w-xs space-y-1.5 z-10 pb-3">
                  <div className="text-xs font-mono-num font-bold text-[#166534]">
                    Loading... {splashProgress}%
                  </div>
                  <div className="h-3 rounded-full bg-white/80 border border-[#86EFAC] overflow-hidden p-0.5">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#4ADE80] to-[#16A34A] transition-all duration-300"
                      style={{ width: `${splashProgress}%` }}
                    />
                  </div>
                </div>
              </div>
            ) : inRoomGameView === 'luck77' && game.type === 'none' ? (
              <div className="flex-1 min-h-0 overflow-y-auto">
                <FruitWheelGame
                  user={user}
                  onUserUpdated={onUserUpdated}
                  onNotify={onNotify}
                  inRoomMode
                  onBack={() => setInRoomGameView('picker')}
                  onOpenWallet={() => {
                    setGamesDrawerOpen(false);
                    setWealthDrawerOpen(true);
                  }}
                  onAnnounceWin={(summary) => sendWs({ type: 'chat:send', text: `🏆 ${summary}` })}
                />
              </div>
            ) : inRoomGameView === 'luck77_splash' && game.type === 'none' ? (
              <div className="relative flex-1 flex flex-col items-center justify-between p-6 bg-[#170733] text-center overflow-hidden">
                <img
                  src="/src/assets/images/luck77_temple_stage_1797643242095.jpg"
                  alt=""
                  aria-hidden="true"
                  decoding="async"
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#170733]/40 via-[#170733]/25 to-[#0C031F]/80" />

                <div className="w-full flex items-center justify-between z-10">
                  <button
                    type="button"
                    onClick={() => setInRoomGameView('picker')}
                    className="px-3 py-1.5 rounded-full bg-black/45 border border-white/20 text-xs font-semibold text-white backdrop-blur-sm"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setGamesDrawerOpen(false)}
                    aria-label="Close games"
                    className="w-8 h-8 rounded-full bg-black/45 border border-white/20 flex items-center justify-center text-white backdrop-blur-sm"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Star Emblem + LUCK 77 Logo */}
                <div className="relative z-10 flex flex-col items-center space-y-2 my-auto">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#F472B6] via-[#FACC15] to-[#EC4899] p-1 shadow-[0_0_40px_rgba(244,114,182,0.85)] flex items-center justify-center">
                    <div className="w-full h-full rounded-full bg-[#1C0738] border-2 border-[#FEF08A] flex items-center justify-center">
                      <span className="text-4xl drop-shadow-[0_0_12px_rgba(253,224,71,0.9)]" aria-hidden="true">★</span>
                    </div>
                  </div>
                  <div className="font-display text-5xl font-black tracking-wide italic bg-gradient-to-b from-[#FFFBEB] via-[#F9A8D4] to-[#EC4899] bg-clip-text text-transparent drop-shadow-[0_6px_18px_rgba(0,0,0,0.9)] leading-none">
                    LUCK
                  </div>
                  <div className="font-display text-5xl font-black tracking-wider italic bg-gradient-to-b from-[#FEF08A] via-[#FACC15] to-[#EA580C] bg-clip-text text-transparent drop-shadow-[0_6px_18px_rgba(0,0,0,0.9)] leading-none -mt-1">
                    77
                  </div>
                </div>

                <div className="w-full max-w-xs space-y-1.5 z-10 pb-3">
                  <div className="relative h-4 rounded-full bg-[#180736]/90 border-2 border-[#FACC15]/75 overflow-hidden p-0.5 shadow-lg">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#F43F5E] via-[#EC4899] to-[#FDE047] transition-all duration-300"
                      style={{ width: `${splashProgress}%` }}
                    />
                    <span className="absolute inset-0 flex items-center justify-center text-[10px] font-mono-num font-black text-white drop-shadow">
                      {splashProgress.toFixed(0)}%
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[#F5D0FE] drop-shadow">
                    {splashProgress < 75 ? 'Loading resources...' : 'Connecting to the network...'}
                  </div>
                </div>
              </div>
            ) : inRoomGameView === 'picker' && game.type === 'none' ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between bg-[#1E0B42]">
                  <div className="flex items-center gap-2">
                    <Gamepad2 className="w-5 h-5 text-[#FDE047]" />
                    <h3 className="font-display text-base font-bold text-white">Room Games</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGamesDrawerOpen(false)}
                    aria-label="Close room games"
                    className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
                  {/* Party Games Menu */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#FDE047]">
                      Party Games
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setGamesDrawerOpen(false);
                          setLuckyBagModalOpen(true);
                        }}
                        className="min-h-[76px] rounded-2xl bg-gradient-to-b from-rose-600/35 to-[#16072D] border border-amber-400/50 p-2 flex flex-col items-center justify-center gap-1 active:scale-95"
                      >
                        <GiftIcon className="w-6 h-6 text-[#FDE047]" />
                        <span className="text-[10px] font-extrabold text-white leading-tight text-center">Lucky Bag</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setGamesDrawerOpen(false);
                          setPkModalOpen(true);
                        }}
                        className="min-h-[76px] rounded-2xl bg-gradient-to-b from-blue-600/35 to-[#16072D] border border-rose-400/50 p-2 flex flex-col items-center justify-center gap-1 active:scale-95"
                      >
                        <Swords className="w-6 h-6 text-rose-300" />
                        <span className="text-[10px] font-extrabold text-white leading-tight text-center">PK Battle</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setGamesDrawerOpen(false);
                          if (canControlRoom && activeRoomMode !== 'video') {
                            handleToggleRoomMode('video');
                          }
                          setMusicSourceTab('youtube');
                          setMusicDrawerOpen(true);
                        }}
                        className="min-h-[76px] rounded-2xl bg-gradient-to-b from-fuchsia-600/35 to-[#16072D] border border-fuchsia-400/50 p-2 flex flex-col items-center justify-center gap-1 active:scale-95"
                      >
                        <Tv className="w-6 h-6 text-fuchsia-200" />
                        <span className="text-[10px] font-extrabold text-white leading-tight text-center">Video/Music</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setInRoomGameView('all_games');
                          sendWs({ type: 'game:select', gameType: 'ludo' });
                        }}
                        className="min-h-[76px] rounded-2xl bg-gradient-to-b from-emerald-600/35 to-[#16072D] border border-emerald-400/50 p-2 flex flex-col items-center justify-center gap-1 active:scale-95"
                      >
                        <Gamepad2 className="w-6 h-6 text-emerald-300" />
                        <span className="text-[10px] font-extrabold text-white leading-tight text-center">Ludo</span>
                      </button>
                    </div>
                  </div>

                  {/* All Existing Royal Jutt Games */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#C4B5FD]">
                      Casino &amp; Arcade
                    </div>
                    <div className="grid grid-cols-4 gap-2.5">
                      {[
                        { id: 'greedylion', view: 'greedylion', label: 'Greedy Lion', badge: 'NEW' },
                        { id: 'baccarat', view: 'baccarat', label: 'Baccarat', badge: 'NEW' },
                        { id: 'teenpatti', view: 'teenpatti', label: 'TEEN PATTI', badge: 'HOT' },
                        { id: 'fruitwheel', view: 'luck77_splash', label: 'LUCK 77', badge: 'HOT' },
                        { id: 'dragontiger', view: 'dragontiger', label: 'Dragon Tiger', badge: 'HOT' },
                        { id: 'bigeater', view: 'bigeater_splash', label: 'Big Eater', badge: '45×' },
                      ].map((tile) => (
                        <button
                          key={tile.id}
                          type="button"
                          onClick={() => setInRoomGameView(tile.view)}
                          className="flex flex-col items-center gap-1.5 p-2 rounded-2xl bg-gradient-to-b from-[#2A1052]/85 to-[#16072D] border border-[#D4AF37]/40 hover:border-[#FACC15] transition-all active:scale-95"
                        >
                          <GameArtworkThumb gameId={tile.id} name={tile.label} size="sm" badge={tile.badge} />
                          <span className="text-[10px] font-extrabold text-[#FDE047] truncate max-w-full">{tile.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : inRoomGameView !== 'all_games' && game.type === 'none' ? (
              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4">
                <SoloGameRunner
                  gameId={inRoomGameView}
                  user={user}
                  onUserUpdated={onUserUpdated}
                  onBack={() => setInRoomGameView('picker')}
                  onNotify={onNotify}
                  onAnnounceWin={(summary) => sendWs({ type: 'chat:send', text: `🏆 ${summary}` })}
                />
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setInRoomGameView('picker')}
                    className="px-3 py-1.5 rounded-full bg-white/10 text-xs font-bold text-[#FDE047]"
                  >
                    ← Quick Grid
                  </button>
                  <button
                    type="button"
                    onClick={() => setGamesDrawerOpen(false)}
                    className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <RoomGamesPanel
                  game={game}
                  user={user}
                  currentUserId={user.id}
                  userCoins={user.coins}
                  sendWs={sendWs}
                  onUserUpdated={onUserUpdated}
                  onNotify={onNotify}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. Audience, Host Controls & Audio Settings Sheet */}
      {controlsDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setControlsDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[86dvh] overflow-y-auto bg-[#160D2B] border border-[#D4AF37]/40 rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-[#F3CF65]" />
                <h3 className="font-display text-base font-bold text-[#F3CF65]">Room Controls &amp; Audience</h3>
              </div>
              <button
                type="button"
                onClick={() => setControlsDrawerOpen(false)}
                className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Audio Controls */}
            <div className="p-3.5 rounded-xl bg-[#0D071B] border border-white/10 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    voiceRef.current?.unlockAudioPlayback();
                    musicRef.current?.unlock();
                    onNotify('Room audio enabled');
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-[#27184A] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Headphones className="w-4 h-4 text-[#F3CF65]" /> Sync Audio
                </button>
                <button
                  type="button"
                  onClick={handleToggleLoopback}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border ${
                    loopbackOn
                      ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F3CF65]'
                      : 'bg-[#190F33] border-white/10 text-[#C4B5FD]'
                  }`}
                >
                  {loopbackOn ? 'Stop Mic Test' : 'Test Mic'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setControlsDrawerOpen(false);
                    setExitPromptOpen(false);
                    onMinimizeRoom();
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-[#7C3AED]/30 border border-[#67E8F9]/50 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <Minimize2 className="w-3.5 h-3.5 text-[#67E8F9]" /> Minimize Room
                </button>
                {amSeated && (
                  <button
                    type="button"
                    onClick={() => {
                      handleLeaveSeat();
                      setControlsDrawerOpen(false);
                    }}
                    className="min-h-[38px] px-3 rounded-xl bg-rose-900/70 text-rose-200 text-xs font-semibold"
                  >
                    Step Down
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <Volume2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span className="text-xs text-[#C4B5FD] w-16">Voice Vol</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={speakerVol}
                  onChange={(e) => setSpeakerVol(Number(e.target.value))}
                  aria-label="Voice speaker volume"
                  className="flex-1 accent-[#D4AF37]"
                />
                <span className="text-xs font-mono-num w-9 text-right">{speakerVol}%</span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setControlsDrawerOpen(false);
                    setPersonalPageUser(user);
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-[#1D1236] border border-[#D4AF37]/30 text-xs font-semibold text-[#F3CF65] inline-flex items-center justify-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" /> My Personal Page
                </button>
                {onOpenPersonalWardrobe && (
                  <button
                    type="button"
                    onClick={() => {
                      setControlsDrawerOpen(false);
                      onOpenPersonalWardrobe();
                    }}
                    className="min-h-[38px] px-3 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
                  >
                    <Palette className="w-3.5 h-3.5" /> Wardrobe Store
                  </button>
                )}
              </div>
            </div>

            {/* VIP & Owner Lounge Theme Quick Card */}
            {canCustomizeTheme && (
              <div className="p-3.5 rounded-xl bg-[#0D071B] border border-[#D4AF37]/25 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#F3CF65]">
                    <Palette className="w-4 h-4" /> Lounge Theme &amp; Animated Velvet
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setControlsDrawerOpen(false);
                      setThemeStudioOpen(true);
                    }}
                    className="min-h-[34px] px-3 rounded-lg bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-[11px] font-bold whitespace-nowrap"
                  >
                    Open Theme Studio
                  </button>
                </div>
                <p className="text-[11px] text-[#B6ACC8]">
                  Room owners and VIP members can switch live animated velvet gradients or upload a custom gallery wallpaper.
                </p>
              </div>
            )}

            {/* Host & Admin Room Governance */}
            {canControlRoom && (
              <div className="p-3.5 rounded-xl bg-[#0D071B] border border-[#D4AF37]/25 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-[#F3CF65]">
                  <Shield className="w-4 h-4" /> Host &amp; Admin Governance
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[#B6ACC8]">Seats:</span>
                  {[8, 16, 24, 30].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => sendWs({ type: 'room:set-seats', maxSeats: cnt })}
                      className={`min-h-[34px] min-w-[38px] px-2 rounded-lg text-xs font-mono-num font-bold ${
                        room.maxSeats === cnt ? 'bg-[#D4AF37] text-[#09080D]' : 'bg-[#1D1236] text-[#C4B5FD]'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <span className="block text-xs text-[#B6ACC8]">Room Stage Theme &amp; Gallery Wallpaper:</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DECORATION_CATALOG.filter((d) => d.category === 'room_bg').map((theme) => {
                      const unlocked = isDecorationUnlockedForUser(
                        theme,
                        user.unlockedDecorations || [],
                        user.vipTier,
                        user.role
                      );
                      const isActiveTheme = !room.customBgUrl && activeRoomTheme === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => sendWs({ type: 'room:set-theme', themeId: theme.id })}
                          className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-between gap-1.5 ${
                            isActiveTheme
                              ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F3CF65]'
                              : 'border-white/10 bg-[#170C30] text-[#E6DFF5] hover:border-white/25'
                          }`}
                        >
                          <span className="truncate">{theme.name}</span>
                          {!unlocked && <Lock className="w-3 h-3 text-amber-300 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  <input
                    ref={roomBgFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setUploadingRoomBg(true);
                      try {
                        await uploadRoomThemeApi(room.id, file);
                        onNotify('Room gallery wallpaper updated for everyone!');
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Unable to upload room wallpaper.');
                      } finally {
                        setUploadingRoomBg(false);
                      }
                    }}
                  />

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={uploadingRoomBg}
                      onClick={() => roomBgFileRef.current?.click()}
                      className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      {uploadingRoomBg ? 'Uploading...' : 'Gallery Wallpaper'}
                    </button>
                    {room.customBgUrl && (
                      <button
                        type="button"
                        onClick={() => sendWs({ type: 'room:clear-custom-bg' })}
                        className="min-h-[38px] px-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs font-semibold"
                      >
                        Clear Photo
                      </button>
                    )}
                  </div>
                </div>

                {/* Edit Room Name, Numeric Room ID & Topic */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSavingRoomMeta(true);
                    try {
                      await updateRoomControlApi(room.id, {
                        name: roomNameDraft.trim(),
                        roomNumber: roomNumberDraft.trim(),
                        topic: roomTopicDraft.trim(),
                      });
                      onNotify('Room Name & ID updated live!');
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Unable to update room info.');
                    } finally {
                      setSavingRoomMeta(false);
                    }
                  }}
                  className="space-y-2 pt-2 border-t border-white/10"
                >
                  <div className="text-[11px] font-semibold text-[#C4B5FD]">Room Name &amp; Numeric ID</div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={48}
                      value={roomNameDraft}
                      onChange={(e) => setRoomNameDraft(e.target.value)}
                      placeholder="Room Name"
                      className="col-span-2 min-h-[38px] px-3 rounded-xl bg-[#170C30] border border-white/15 text-xs text-white"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={12}
                      value={roomNumberDraft}
                      onChange={(e) => setRoomNumberDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, 12))}
                      placeholder="ID Number"
                      className="min-h-[38px] px-2.5 rounded-xl bg-[#170C30] border border-[#D4AF37]/30 text-xs font-mono-num text-[#F3CF65]"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={120}
                      value={roomTopicDraft}
                      onChange={(e) => setRoomTopicDraft(e.target.value)}
                      placeholder="Room topic..."
                      className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#170C30] border border-white/15 text-xs text-white"
                    />
                    <button
                      type="submit"
                      disabled={savingRoomMeta}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-xs font-bold shrink-0 disabled:opacity-50"
                    >
                      {savingRoomMeta ? 'Saving...' : 'Save Info'}
                    </button>
                  </div>
                </form>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'room:toggle-stage-lock', locked: !stageLocked })}
                    className="min-h-[38px] px-3 rounded-xl bg-[#1D1236] border border-white/15 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {stageLocked ? <Unlock className="w-3.5 h-3.5 text-amber-300" /> : <Lock className="w-3.5 h-3.5" />}
                    {stageLocked ? 'Unlock Stage' : 'Lock Stage'}
                  </button>
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'room:mute-all' })}
                    className="min-h-[38px] px-3 rounded-xl bg-[#1D1236] border border-white/15 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <MicOff className="w-3.5 h-3.5" /> Mute All Speakers
                  </button>
                </div>
              </div>
            )}

            {/* Members & Listeners List */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#C4B5FD]">
                In Room ({members.length}) · Audience ({listeners.length})
              </div>
              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {members.map((m) => (
                  <div
                    key={m.userId}
                    className="p-2 rounded-xl bg-[#0D071B] border border-white/10 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setControlsDrawerOpen(false);
                        void openMemberPersonalPage(m);
                      }}
                      className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                    >
                      <span className="relative inline-flex shrink-0">
                        <AvatarWithFrame
                          avatarUrl={m.avatarUrl}
                          displayName={m.displayName}
                          frameId={m.decorations?.frame}
                          frameMeta={m.activeFrameMeta}
                          size="xs"
                          showBadgeCrest={false}
                        />
                        {seatGiftBursts[m.userId] && (
                          <span
                            key={seatGiftBursts[m.userId].seq}
                            className="pointer-events-none absolute -top-5 left-1/2 z-20 animate-seat-gift text-xl drop-shadow-[0_2px_8px_rgba(243,207,101,0.9)]"
                            aria-hidden="true"
                          >
                            {seatGiftBursts[m.userId].gift.emoji}
                          </span>
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-semibold text-white truncate">{m.displayName}</span>
                          <LevelBadge type="id" level={m.idLevel ?? 1} size="xs" />
                          <LevelBadge type="gift" level={m.giftingLevel ?? 1} size="xs" showLabel />
                        </div>
                        <div className="text-[10px] text-[#A89EC0]">
                          {m.seatIndex !== null ? `Seat No.${m.seatIndex + 1}` : 'Audience'} · {ROLE_LABELS[m.role]}
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setControlsDrawerOpen(false);
                          void openMemberPersonalPage(m);
                        }}
                        className="p-1.5 rounded-lg bg-[#27184A] text-[#C4B5FD]"
                        title={`Personal Page: ${m.displayName}`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {m.userId !== user.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setGiftTargetId(m.userId);
                            setControlsDrawerOpen(false);
                            setShowGiftTray(true);
                          }}
                          className="p-1.5 rounded-lg bg-[#27184A] text-[#F3CF65]"
                          title={`Gift ${m.displayName}`}
                        >
                          <GiftIcon className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canControlRoom && m.userId !== user.id && m.seatIndex === null && (
                        <button
                          type="button"
                          onClick={() => sendWs({ type: 'room:mod-seat', targetUserId: m.userId })}
                          className="p-1.5 rounded-lg bg-emerald-900/50 text-emerald-300"
                          title="Pull to mic"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canControlRoom && m.userId !== user.id && (
                        <button
                          type="button"
                          onClick={() => sendWs({ type: 'room:mod-kick', targetUserId: m.userId })}
                          className="p-1.5 rounded-lg bg-rose-900/50 text-rose-300"
                          title="Kick from room"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. Contribution Ranking Bottom Sheet (Day | Week | Monthly) */}
      <RoomContributionSheet
        open={wealthDrawerOpen}
        roomId={effectiveRoom.id}
        onClose={() => setWealthDrawerOpen(false)}
        onOpenGiftTray={() => setShowGiftTray(true)}
        onSelectUser={(uid) => {
          const found = members.find((m) => m.userId === uid);
          if (found) {
            setWealthDrawerOpen(false);
            void openMemberPersonalPage(found);
          }
        }}
      />

      {/* 7. Room Profile & Member Sheet */}
      <RoomProfileSheet
        open={roomProfileOpen}
        room={effectiveRoom}
        members={members}
        fallbackCover={CREST_FALLBACK}
        canEdit={canControlRoom}
        onClose={() => setRoomProfileOpen(false)}
        onOpenSettings={() => setRoomSettingsOpen(true)}
        onOpenRewards={() => setShowGiftTray(true)}
        onSelectMember={(m) => {
          setRoomProfileOpen(false);
          void openMemberPersonalPage(m);
        }}
        onNotify={onNotify}
      />

      {/* 8. Full-Screen Room Setting Screen */}
      <RoomSettingScreen
        open={roomSettingsOpen}
        room={effectiveRoom}
        members={members}
        fallbackCover={CREST_FALLBACK}
        onClose={() => setRoomSettingsOpen(false)}
        onRoomUpdated={(updated) => setRoomOverride(updated)}
        onOpenThemeStudio={() => setThemeStudioOpen(true)}
        onOpenGuestsSetting={() => setControlsDrawerOpen(true)}
        onNotify={onNotify}
      />

      {personalPageUser && (
        <PersonalPageModal
          member={personalPageUser}
          isSelf={personalPageUser.id === user.id}
          onClose={() => setPersonalPageUser(null)}
          onSendGift={() => {
            setGiftTargetId(personalPageUser.id);
            setShowGiftTray(true);
          }}
          onOpenWardrobe={
            personalPageUser.id === user.id && onOpenPersonalWardrobe
              ? onOpenPersonalWardrobe
              : undefined
          }
        />
      )}

      {showCreateGiftModal && canManageGifts && (
        <CreateGiftModal
          recipientName={members.find((m) => m.userId === giftTargetId)?.displayName || 'Room Member'}
          onClose={() => setShowCreateGiftModal(false)}
          onNotify={onNotify}
          onCreated={(gift, sendImmediately) => {
            setShowCreateGiftModal(false);
            setCustomGifts((prev) => [gift, ...prev.filter((g) => g.id !== gift.id)]);
            setGiftFilter('video');
            if (sendImmediately) {
              setShowGiftTray(false);
              sendWs({ type: 'gift:send', giftId: gift.id, receiverId: giftTargetId });
              onNotify(`Created and sent "${gift.name}"!`);
            } else {
              setShowGiftTray(true);
              onNotify(`"${gift.name}" added to the room gift tray!`);
            }
          }}
        />
      )}

      {/* Compact Center Bursting Black Egg With White Coins Inside */}
      {luckyBackupOrb && (
        <div
          key={luckyBackupOrb.id}
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-0 z-[75] flex items-center justify-center px-3"
        >
          <div key={luckyBackupOrb.id} className="lucky-egg-stage">
            <div className="lucky-egg-wrap">
              <span className="lucky-egg-shell-top" aria-hidden="true" />
              <span className="lucky-egg-shell-bottom" aria-hidden="true" />
              <span className="lucky-egg-crack" aria-hidden="true" />
              <div className="lucky-egg-reveal relative z-10 flex flex-col items-center justify-center rounded-full bg-black/90 px-2 py-1 ring-1 ring-white/35 shadow-[0_0_12px_rgba(0,0,0,0.95)]">
                <span className="text-[7px] font-black uppercase tracking-[0.06em] text-white/80 leading-none">
                  +Coins
                </span>
                <span className="mt-0.5 font-mono-num text-xs sm:text-sm font-black text-white leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] whitespace-nowrap">
                  +{formatCompactSeatCoins(luckyBackupOrb.coins)}
                </span>
              </div>
            </div>
            {luckyBackupOrb.combo > 1 && (
              <div className="lucky-egg-reveal mt-1 rounded-full border border-white/55 bg-black/90 px-2 py-0.5 text-[9px] font-black text-white font-mono-num shadow-lg">
                ×{luckyBackupOrb.combo}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Transparent Floating Animated Gift Stage (ZERO dark box — floats over the live voice room like the video!) */}
      {showGiftEffects && liveGiftStrip && !activeFullScreenGift && (
        <TransparentGiftStage activeGift={liveGiftStrip} trayOpen={showGiftTray} />
      )}

      {/* Slim Centered Bottom Gift Strip (Picture/logo gift plays on the receiver's seat) */}
      {showGiftEffects && liveGiftStrip && !activeFullScreenGift && (
        <div
          key={liveGiftStrip.seq}
          className="pointer-events-none fixed left-1/2 -translate-x-1/2 bottom-[74px] sm:bottom-[84px] z-[48] max-w-[90vw]"
        >
          <div className="animate-gift-strip-in relative inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#2D0E5E]/92 via-[#58168C]/92 to-[#2D0E5E]/92 border border-[#F3CF65]/70 shadow-[0_4px_14px_rgba(0,0,0,0.5)] backdrop-blur-md whitespace-nowrap">
            <span className="text-xs leading-none shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]">
              {liveGiftStrip.gift.emoji}
            </span>
            <span className="text-[10px] sm:text-[11px] font-bold text-[#FDE047] truncate max-w-[150px] sm:max-w-[200px]">
              {liveGiftStrip.senderName} <span className="text-white/75 font-normal">→</span> {liveGiftStrip.receiverName}
            </span>
            <span className="text-[10px] text-white/90 font-medium truncate max-w-[72px]">
              {liveGiftStrip.gift.name}
            </span>
            <span className="px-1 py-[0.5px] rounded-full bg-[#F3CF65]/20 border border-[#F3CF65]/45 text-[#FDE68A] text-[9px] font-mono-num font-bold shrink-0">
              +{formatCompactSeatCoins(liveGiftStrip.totalCost)}
            </span>
            {liveGiftStrip.combo > 1 && (
              <span className="text-[11px] font-black italic text-[#FDE047] font-mono-num drop-shadow-[0_1px_4px_rgba(253,224,71,0.6)] animate-gift-combo shrink-0">
                ×{liveGiftStrip.combo}
              </span>
            )}
          </div>
        </div>
      )}

      {/* External TikTok-Style Floating Combo Button (works on ALL gifts including Lucky) */}
      {!showGiftTray && !activeFullScreenGift && progConfig.comboEnabled && (
        <GiftComboOverlay
          session={externalCombo}
          availableCoins={Math.max(0, user.coins - pendingCoinSpend)}
          milestones={progConfig.comboMilestones}
          onComboTap={() => {
            if (!externalCombo) return;
            const totalCost = externalCombo.gift.cost * externalCombo.quantity;
            const liveAvailable = Math.max(0, user.coins - pendingCoinSpend);
            if (liveAvailable < totalCost) {
              onNotify(`Need ${totalCost.toLocaleString()} Royal Coins for ${externalCombo.gift.name}.`);
              return;
            }
            setPendingCoinSpend((prev) => prev + totalCost);
            if (pendingSpendTimerRef.current) window.clearTimeout(pendingSpendTimerRef.current);
            pendingSpendTimerRef.current = window.setTimeout(() => setPendingCoinSpend(0), 2500);

            setExternalCombo((prev) => {
              if (!prev) return null;
              const nextCount = Math.min(progConfig.comboMaxBurst, prev.count + prev.quantity);
              return {
                ...prev,
                count: nextCount,
                expiresAt: Date.now() + progConfig.comboWindowMs,
                windowMs: progConfig.comboWindowMs,
                seq: Date.now() + Math.random(),
                milestoneHit: getComboMilestoneHit(nextCount, progConfig.comboMilestones),
              };
            });

            sendWs({
              type: 'gift:send',
              giftId: externalCombo.gift.id,
              receiverId: externalCombo.receiverId,
              quantity: externalCombo.quantity,
              requestId: crypto.randomUUID(),
            });
          }}
          onDismiss={() => setExternalCombo(null)}
        />
      )}

      {/* Full-Screen Video Gift Show (ONLY real video gifts play on the big screen) */}
      {showGiftEffects && activeFullScreenGift && isFullScreenGift(activeFullScreenGift.gift) && (
        activeFullScreenGift.gift.videoUrl && !giftVideoFallback ? (
          <div className="fixed inset-0 z-[60] bg-black flex items-center justify-center">
            <video
              ref={giftVideoRef}
              key={`${activeFullScreenGift.gift.id}-${activeFullScreenGift.gift.videoUrl}`}
              src={activeFullScreenGift.gift.videoUrl}
              autoPlay
              playsInline
              preload="auto"
              muted={giftVideoMuted}
              onCanPlay={(e) => attemptPlayGiftVideo(e.currentTarget, false)}
              onEnded={closeActiveGift}
              onError={() => setGiftVideoFallback(true)}
              className={`w-full h-full ${giftVideoFitCover ? 'object-cover' : 'object-contain'}`}
            />

            {/* Measured Top Gradient Scrim with Sender, Gift Title, Sound, Fit & Close Controls */}
            <div className="fixed top-0 inset-x-0 z-10 bg-gradient-to-b from-black/85 via-black/45 to-transparent px-4 pt-4 pb-10 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-3xl shrink-0">{activeFullScreenGift.gift.emoji}</span>
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-bold text-[#F3CF65] truncate">
                    {activeFullScreenGift.senderName} → {activeFullScreenGift.receiverName}
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-white truncate">
                    {activeFullScreenGift.gift.name}
                  </div>
                  <div className="text-[11px] text-[#E6DFF5] font-mono-num flex flex-wrap items-center gap-1.5">
                    <span>
                      {(activeFullScreenGift.totalCost ?? activeFullScreenGift.gift.cost).toLocaleString()} Royal Coins
                    </span>
                    <span className="px-1.5 py-[1px] rounded-full bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 font-bold">
                      Receiver +{(activeFullScreenGift.totalCost ?? activeFullScreenGift.gift.cost).toLocaleString()} Exchange Coins
                    </span>
                    {activeFullScreenGift.luckyMultiplier && activeFullScreenGift.luckyBonusCoins
                      ? ` · 🎰 ${activeFullScreenGift.luckyMultiplier}x (+${activeFullScreenGift.luckyBonusCoins.toLocaleString()})`
                      : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setGiftVideoFitCover((v) => !v)}
                  aria-label={giftVideoFitCover ? 'Fit full video frame' : 'Fill full screen'}
                  title={giftVideoFitCover ? 'Fit full video frame' : 'Fill full screen'}
                  className="min-w-[44px] min-h-[44px] rounded-full bg-black/55 border border-white/25 text-white flex items-center justify-center backdrop-blur-sm"
                >
                  {giftVideoFitCover ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
                </button>
                {activeFullScreenGift.gift.mediaType !== 'image' && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextMuted = !giftVideoMuted;
                      setGiftVideoMuted(nextMuted);
                      if (giftVideoRef.current) {
                        giftVideoRef.current.muted = nextMuted;
                      }
                    }}
                    aria-label={giftVideoMuted ? 'Unmute gift video' : 'Mute gift video'}
                    className="min-w-[44px] min-h-[44px] rounded-full bg-black/55 border border-white/25 text-white flex items-center justify-center backdrop-blur-sm"
                  >
                    {giftVideoMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeActiveGift}
                  aria-label="Close full-screen gift"
                  className="min-w-[44px] min-h-[44px] rounded-full bg-black/65 border border-[#F3CF65]/60 text-white flex items-center justify-center backdrop-blur-sm"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        ) : (activeFullScreenGift.gift.thumbnailUrl || giftVideoFallback || activeFullScreenGift.gift.category === 'cp') ? (
          <CpVideoGiftShow
            celebration={activeFullScreenGift}
            muted={giftVideoMuted}
            onToggleMute={() => setGiftVideoMuted((m) => !m)}
            onClose={closeActiveGift}
          />
        ) : (
          <div
            onClick={closeActiveGift}
            className="fixed inset-0 z-[60] bg-[#0B0617]/88 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center"
          >
            <button
              type="button"
              onClick={closeActiveGift}
              aria-label="Close gift show"
              className="fixed top-4 right-4 min-w-[44px] min-h-[44px] rounded-full bg-white/10 border border-[#F3CF65]/50 text-white flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-sm w-full rounded-3xl bg-gradient-to-b from-[#2A1052] to-[#140829] border-2 border-[#F3CF65] p-6 shadow-[0_0_60px_rgba(212,175,55,0.45)] space-y-3"
            >
              <div className="text-7xl animate-bounce drop-shadow-[0_10px_25px_rgba(243,207,101,0.5)]">
                {activeFullScreenGift.gift.emoji}
              </div>
              <div className="text-sm font-bold text-[#F3CF65]">
                {activeFullScreenGift.senderName} → {activeFullScreenGift.receiverName}
              </div>
              <div className="font-display text-xl font-extrabold text-white">
                {activeFullScreenGift.gift.name}
              </div>
              <div className="text-xs font-mono-num text-[#E6DFF5]">
                {activeFullScreenGift.gift.cost.toLocaleString()} Royal Coins
                {activeFullScreenGift.luckyMultiplier && activeFullScreenGift.luckyBonusCoins
                  ? ` · 🎰 ${activeFullScreenGift.luckyMultiplier}x (+${activeFullScreenGift.luckyBonusCoins.toLocaleString()})`
                  : ''}
              </div>
            </div>
          </div>
        )
      )}

      {/* Room Minimize or Leave Options Modal */}
      {exitPromptOpen && (
        <div
          className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setExitPromptOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm bg-[#160D2B] border border-[#D4AF37]/45 rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-[#F3CF65]">Leave or Minimize Room?</h3>
                <p className="text-xs text-[#C4B5FD] truncate mt-0.5">
                  {room.name} · {members.length} online
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExitPromptOpen(false)}
                aria-label="Stay in room"
                className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setExitPromptOpen(false);
                  onMinimizeRoom();
                }}
                className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6366F1] hover:opacity-95 text-white flex items-center justify-between gap-3 text-left shadow-lg"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <Minimize2 className="w-4 h-4 text-[#67E8F9]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold leading-tight">Minimize Room</div>
                    <div className="text-[11px] text-[#E9D5FF] truncate">
                      Keep voice, mic &amp; music live while browsing
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-white/80 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setExitPromptOpen(false);
                  onLeaveRoom();
                }}
                className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/45 text-rose-100 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-rose-500/25 flex items-center justify-center shrink-0">
                    <LogOut className="w-4 h-4 text-rose-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold leading-tight">Leave Room</div>
                    <div className="text-[11px] text-rose-200/80 truncate">
                      Exit stage and disconnect audio
                    </div>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setExitPromptOpen(false)}
                className="w-full min-h-[44px] rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#D6CEE8]"
              >
                Stay in Room
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lounge Theme & Animated Velvet Studio */}
      <LoungeThemeStudioModal
        open={themeStudioOpen}
        room={effectiveRoom}
        activeThemeId={activeRoomTheme}
        user={user}
        onClose={() => setThemeStudioOpen(false)}
        onApplyTheme={(nextThemeId) => sendWs({ type: 'room:set-theme', themeId: nextThemeId })}
        onClearCustomBg={() => sendWs({ type: 'room:clear-custom-bg' })}
        onUserUpdated={onUserUpdated}
        onNotify={onNotify}
      />

      {/* Room Share Modal */}
      <RoomShareModal
        open={shareModalOpen}
        room={effectiveRoom}
        onClose={() => setShareModalOpen(false)}
        onNotify={onNotify}
      />

      {/* Room Tools Modal */}
      <RoomToolsModal
        open={toolsModalOpen}
        roomMode={activeRoomMode}
        canModerate={canControlRoom}
        effectsEnabled={showGiftEffects}
        onClose={() => setToolsModalOpen(false)}
        onOpenMusic={() => setMusicDrawerOpen(true)}
        onOpenStore={() => {
          if (onOpenPersonalWardrobe) onOpenPersonalWardrobe();
          else setThemeStudioOpen(true);
        }}
        onToggleEffects={() => {
          const next = !showGiftEffects;
          setShowGiftEffects(next);
          onNotify(next ? 'Visual effects turned ON.' : 'Visual effects turned OFF.');
        }}
        chatVisible={showRoomChat}
        onToggleChat={() => {
          const next = !showRoomChat;
          setShowRoomChat(next);
          onNotify(next ? 'Room chat shown.' : 'Room chat hidden.');
        }}
        onOpenGallery={() => setRoomGalleryOpen(true)}
        onOpenTheme={canCustomizeTheme ? () => setThemeStudioOpen(true) : undefined}
        onOpenMyItems={() => setMyItemsSheetOpen(true)}
        onCleanChat={() => void handleCleanChatAction()}
        onOpenActivity={() => setActivitySheetOpen(true)}
        onToggleRoomMode={handleToggleRoomMode}
      />

      {/* Lucky Bag Modal */}
      <RoomLuckyBagModal
        open={luckyBagModalOpen}
        roomId={effectiveRoom.id}
        user={user}
        bags={luckyBags}
        onClose={() => setLuckyBagModalOpen(false)}
        onUserUpdated={onUserUpdated}
        onBagsUpdated={(next) => onLuckyBagsUpdated?.(next)}
        onNotify={onNotify}
      />

      {/* PK Battle Modal */}
      <RoomPkBattleModal
        open={pkModalOpen}
        roomId={effectiveRoom.id}
        members={members}
        pkBattle={pkBattle}
        canModerate={canControlRoom}
        onClose={() => setPkModalOpen(false)}
        onPkUpdated={(next) => onPkUpdated?.(next)}
        onNotify={onNotify}
      />

      {/* Room Activity Log */}
      <RoomActivitySheet
        open={activitySheetOpen}
        roomId={effectiveRoom.id}
        onClose={() => setActivitySheetOpen(false)}
      />

      {/* My Items (Gift Bag & Unlocked Decorations) */}
      <RoomMyItemsSheet
        open={myItemsSheetOpen}
        user={user}
        onClose={() => setMyItemsSheetOpen(false)}
        onOpenStore={() => {
          if (onOpenPersonalWardrobe) onOpenPersonalWardrobe();
          else setThemeStudioOpen(true);
        }}
        onOpenGifts={() => setShowGiftTray(true)}
      />
    </div>
  );
};
