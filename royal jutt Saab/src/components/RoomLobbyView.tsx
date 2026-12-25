import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Home,
  ImagePlus,
  Lock,
  Music2,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { BannerTargetTab, HomeBanner, RoomCategory, RoomSummary, SocialSummary, UserProfile } from '../shared/types';
import { RoomThemeBackdrop } from './RoomThemeBackdrop';
import { canUserManageHomeBanners, fetchHomeBannersApi } from '../services/api';
import { HomeBannerManagerModal } from './HomeBannerManagerModal';
import { resolveRoomCoverUrl } from '../shared/r2Media';

const LOBBY_HERO_IMG = '/src/assets/images/room_lobby_hero_1797640175848.jpg';
const RANK_CARD_IMG = '/src/assets/images/card_rank_icon_1797640177331.jpg';
const FAMILY_CARD_IMG = '/src/assets/images/card_family_icon_1797640175564.jpg';
const CP_CARD_IMG = '/src/assets/images/card_cp_icon_1797640178158.jpg';

interface RoomLobbyViewProps {
  user: UserProfile | null;
  rooms: RoomSummary[];
  activeRoomId: string | null;
  social: SocialSummary;
  onJoinRoom: (room: RoomSummary) => void;
  onOpenCreateRoom: () => void;
  onOpenRankings: () => void;
  onOpenGames: (soloGameId?: string) => void;
  onOpenFamily: () => void;
  onOpenMe: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenWallet?: () => void;
  onOpenBonds?: (tab: 'cp' | 'brother' | 'sister') => void;
  onNotify?: (msg: string) => void;
}

export const RoomLobbyView: React.FC<RoomLobbyViewProps> = ({
  user,
  rooms,
  activeRoomId,
  social,
  onJoinRoom,
  onOpenCreateRoom,
  onOpenRankings,
  onOpenGames,
  onOpenFamily,
  onOpenMe,
  onOpenAuth,
  onOpenWallet,
  onOpenBonds,
  onNotify,
}) => {
  const [topTab, setTopTab] = useState<'hot' | 'mine'>('hot');
  const [mineTab, setMineTab] = useState<'visited' | 'follow' | 'joined'>('visited');
  const [categoryFilter, setCategoryFilter] = useState<'All' | RoomCategory>('All');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [banners, setBanners] = useState<HomeBanner[]>([]);
  const [bannerIdx, setBannerIdx] = useState(0);
  const [bannerManagerOpen, setBannerManagerOpen] = useState(false);

  const canManageBanners = canUserManageHomeBanners(user);

  useEffect(() => {
    let active = true;
    void fetchHomeBannersApi().then((list) => {
      if (active) setBanners(list.filter((b) => b.enabled));
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (banners.length <= 1) return;
    const id = window.setInterval(() => {
      setBannerIdx((prev) => (prev + 1) % banners.length);
    }, 5000);
    return () => window.clearInterval(id);
  }, [banners.length]);

  useEffect(() => {
    if (bannerIdx >= banners.length && banners.length > 0) {
      setBannerIdx(0);
    }
  }, [bannerIdx, banners.length]);

  const handleBannerAction = (target: BannerTargetTab) => {
    if (target === 'games') onOpenGames();
    else if (target === 'rankings') onOpenRankings();
    else if (target === 'family') onOpenFamily();
    else if (target === 'bonds') onOpenBonds?.('cp');
    else if (target === 'wallet') {
      if (onOpenWallet) onOpenWallet();
      else onOpenMe();
    } else if (target === 'create_room') onOpenCreateRoom();
  };

  const activeBanner = banners.length > 0 ? banners[bannerIdx % banners.length] : null;

  const q = searchQuery.trim().toLowerCase();
  const matchesSearch = (r: RoomSummary) =>
    !q ||
    r.name.toLowerCase().includes(q) ||
    r.topic.toLowerCase().includes(q) ||
    (r.roomNumber || '').toLowerCase().includes(q);

  const hotRooms = rooms.filter((r) => {
    const matchesCat = categoryFilter === 'All' || r.category === categoryFilter;
    return matchesCat && matchesSearch(r);
  });

  const myHostedRoom = user ? rooms.find((r) => r.hostId === user.id) : null;
  const visitedSet = new Set(social.visitedRoomIds);
  const followingSet = new Set(social.followingIds);

  const mineRooms = rooms.filter((r) => {
    if (!matchesSearch(r)) return false;
    if (mineTab === 'visited') return visitedSet.has(r.id) || r.id === activeRoomId;
    if (mineTab === 'follow') return r.hostId ? followingSet.has(r.hostId) : false;
    return r.hostId === user?.id || r.id === activeRoomId;
  });

  const displayedRooms = topTab === 'hot' ? hotRooms : mineRooms;

  return (
    <div className="min-h-[calc(100dvh-4rem)] pb-24 md:pb-12 bg-gradient-to-b from-[#4C1291] via-[#1B0938] to-[#0B0417]">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 pt-3 space-y-4">
        {/* Top Lobby Row: Mine / Hot  +  Search / Create Room */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setTopTab('mine')}
              className={`relative py-2 text-lg font-bold transition-colors whitespace-nowrap ${
                topTab === 'mine' ? 'text-white' : 'text-[#CBB6EB]/75 hover:text-white'
              }`}
            >
              Mine
              {topTab === 'mine' && (
                <span className="absolute left-1/2 -translate-x-1/2 -bottom-0.5 w-6 h-1 rounded-full bg-gradient-to-r from-[#F3CF65] to-[#EC4899]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setTopTab('hot')}
              className={`relative py-2 text-lg font-bold transition-colors whitespace-nowrap ${
                topTab === 'hot' ? 'text-white' : 'text-[#CBB6EB]/75 hover:text-white'
              }`}
            >
              Hot
              {topTab === 'hot' && (
                <span className="absolute left-1/2 -translate-x-1/2 -bottom-0.5 w-6 h-1 rounded-full bg-gradient-to-r from-[#F3CF65] to-[#EC4899]" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search rooms"
              className="min-h-[42px] min-w-[42px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
            >
              {searchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={onOpenCreateRoom}
              aria-label="Create or host a voice room"
              className="min-h-[42px] min-w-[42px] rounded-xl bg-gradient-to-br from-[#A855F7] to-[#EC4899] hover:brightness-110 flex items-center justify-center text-white shadow-lg"
            >
              <Home className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Collapsible Search Input */}
        {searchOpen && (
          <div className="relative">
            <Search className="w-4 h-4 text-[#CBB6EB] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search room name, topic, or Room ID..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#140729] border border-[#A855F7]/40 text-sm text-white placeholder-[#A78BFA] focus:outline-none focus:border-[#D4AF37]"
            />
          </div>
        )}

        {/* Spacious Hero Banner Carousel (shown on BOTH Hot & Mine) */}
        <div className="relative rounded-2xl overflow-hidden border border-[#F3CF65]/45 h-[168px] sm:h-[220px] md:h-[240px] shadow-2xl bg-[#180736] group">
          {activeBanner ? (
            <div
              role={activeBanner.targetTab !== 'none' ? 'button' : undefined}
              tabIndex={activeBanner.targetTab !== 'none' ? 0 : undefined}
              onClick={() => activeBanner.targetTab !== 'none' && handleBannerAction(activeBanner.targetTab)}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && activeBanner.targetTab !== 'none') {
                  e.preventDefault();
                  handleBannerAction(activeBanner.targetTab);
                }
              }}
              className={`relative w-full h-full ${activeBanner.targetTab !== 'none' ? 'cursor-pointer' : ''}`}
            >
              <img
                src={activeBanner.imageUrl}
                alt={activeBanner.title || 'ROYAL JUTT Banner'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              {activeBanner.showTextOverlay && (activeBanner.title || activeBanner.subtitle) && (
                <>
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                  <div className="absolute bottom-3.5 left-4 right-4 z-10">
                    {activeBanner.title && (
                      <div className="font-display text-lg sm:text-2xl font-bold text-[#F3CF65] drop-shadow truncate">
                        {activeBanner.title}
                      </div>
                    )}
                    {activeBanner.subtitle && (
                      <div className="text-xs sm:text-sm text-white/95 drop-shadow line-clamp-2">
                        {activeBanner.subtitle}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="relative w-full h-full">
              <img
                src={LOBBY_HERO_IMG}
                alt="ROYAL JUTT Official Voice Lounge"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover absolute inset-0"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#23094A]/35 via-[#180736]/60 to-[#0B0318]/90" />
              <div className="relative z-10 h-full p-4 sm:p-6 flex flex-col justify-center items-end text-right">
                <div className="font-display text-2xl sm:text-3xl font-bold text-[#F3CF65] tracking-wider drop-shadow">
                  ROYAL JUTT
                </div>
                <div className="text-xs sm:text-sm text-[#F5E8FF] mt-1 leading-snug max-w-[220px] sm:max-w-sm">
                  30-Seat Voice · Music · HD Games
                </div>
                <div className="mt-3.5 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={onOpenCreateRoom}
                    className="min-h-[38px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Host Room
                  </button>
                  {!user && (
                    <button
                      type="button"
                      onClick={() => onOpenAuth('register')}
                      className="min-h-[38px] px-4 rounded-xl bg-[#9333EA] hover:bg-[#A855F7] text-white text-xs font-bold whitespace-nowrap"
                    >
                      Join (+1M)
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Owner / Admin Banner Control Button */}
          {canManageBanners && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setBannerManagerOpen(true);
              }}
              className="absolute top-2.5 left-2.5 z-20 min-h-[32px] px-2.5 rounded-xl bg-black/65 hover:bg-black/85 backdrop-blur-sm border border-[#F3CF65]/70 text-[#F3CF65] text-[11px] font-bold inline-flex items-center gap-1.5 shadow-lg"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              Banner
            </button>
          )}

          {/* Carousel Prev / Next Arrows */}
          {banners.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous banner"
                onClick={(e) => {
                  e.stopPropagation();
                  setBannerIdx((prev) => (prev - 1 + banners.length) % banners.length);
                }}
                className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next banner"
                onClick={(e) => {
                  e.stopPropagation();
                  setBannerIdx((prev) => (prev + 1) % banners.length);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/45 backdrop-blur-sm">
                {banners.map((b, i) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-label={`Banner slide ${i + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setBannerIdx(i);
                    }}
                    className={`h-1.5 rounded-full transition-all ${
                      i === bannerIdx % banners.length ? 'w-5 bg-[#F3CF65]' : 'w-1.5 bg-white/50'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        {topTab === 'hot' ? (
          <>

            {/* 3-Column Feature Shortcut Cards: Rank / Family / CP */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
              {[
                { label: 'Rank', img: RANK_CARD_IMG, onClick: onOpenRankings, accent: 'from-[#5B21B6] via-[#3E137D] to-[#260A54]' },
                { label: 'Family', img: FAMILY_CARD_IMG, onClick: onOpenFamily, accent: 'from-[#7E22CE] via-[#53138A] to-[#2F0859]' },
                { label: 'CP', img: CP_CARD_IMG, onClick: () => onOpenGames(), accent: 'from-[#86198F] via-[#581270] to-[#2F0852]' },
              ].map((card) => (
                <button
                  key={card.label}
                  type="button"
                  onClick={card.onClick}
                  className={`relative h-[68px] sm:h-[86px] rounded-2xl overflow-hidden border border-white/15 hover:border-[#F3CF65]/60 bg-gradient-to-br ${card.accent} shadow-lg flex items-center justify-between gap-1.5 pl-2.5 pr-1.5 sm:px-3.5 text-left group transition-all`}
                >
                  <span className="relative z-10 text-xs sm:text-base font-bold text-white drop-shadow leading-tight whitespace-nowrap">
                    {card.label}
                  </span>
                  <div className="w-[46px] h-[46px] sm:w-[62px] sm:h-[62px] rounded-xl overflow-hidden shrink-0 ring-1 ring-[#F3CF65]/35 shadow-md">
                    <img
                      src={card.img}
                      alt={card.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover scale-[1.22] group-hover:scale-[1.3] transition-transform"
                    />
                  </div>
                </button>
              ))}
            </div>

            {/* Quick Games Launch Strip */}
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              <button
                type="button"
                onClick={() => onOpenGames()}
                className="min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F59E0B] text-[#09080D] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                Games (7)
              </button>
              <button
                type="button"
                onClick={() => onOpenGames('teenpatti')}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#4A1238] hover:bg-[#5E1647] border border-[#F59E0B]/45 text-[#FEF08A] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span aria-hidden="true">🃏</span>
                TEEN PATTI
              </button>
              <button
                type="button"
                onClick={() => onOpenGames('fruitwheel')}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#271050] hover:bg-[#34166B] border border-[#A855F7]/40 text-[#E9D5FF] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span aria-hidden="true">7️⃣</span>
                LUCK 77
              </button>
              <button
                type="button"
                onClick={() => onOpenGames('dragontiger')}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#271050] hover:bg-[#34166B] border border-[#A855F7]/40 text-[#E9D5FF] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span aria-hidden="true">🐉</span>
                Dragon Tiger
              </button>
            </div>

            {/* Category Filter Chips */}
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              {(['All', 'Voice & Music', 'Gaming', 'VIP Lounge'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`min-h-[36px] px-4 rounded-full text-xs font-bold whitespace-nowrap shrink-0 border transition-colors ${
                    categoryFilter === cat
                      ? 'bg-gradient-to-r from-[#A855F7] to-[#C026D3] border-[#E879F9] text-white'
                      : 'bg-[#190A33] border-white/15 text-[#D9C6F8] hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="space-y-4">
            {/* My Room Banner */}
            <div className="rounded-2xl bg-gradient-to-r from-[#2D0E5E] to-[#1A0836] border border-[#D4AF37]/35 p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#F3CF65] truncate">
                  {myHostedRoom ? myHostedRoom.name : 'Start Your Own Voice Room'}
                </div>
                <div className="text-xs text-[#D9C6F8] truncate">
                  {myHostedRoom
                    ? `ID: ${myHostedRoom.roomNumber || myHostedRoom.id.slice(0, 8)} · ${myHostedRoom.memberCount} online`
                    : 'Host up to 30 live seats with music & animated velvet themes.'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => (myHostedRoom ? onJoinRoom(myHostedRoom) : onOpenCreateRoom())}
                className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold whitespace-nowrap shrink-0"
              >
                {myHostedRoom ? 'Enter' : 'Create'}
              </button>
            </div>

            {/* Mine Sub-Tabs */}
            <div className="grid grid-cols-3 border-b border-white/10">
              {([
                { id: 'visited', label: 'Visited' },
                { id: 'follow', label: 'Follow' },
                { id: 'joined', label: 'Joined' },
              ] as const).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setMineTab(st.id)}
                  className={`py-2.5 text-sm font-bold border-b-2 transition-colors ${
                    mineTab === st.id
                      ? 'border-[#F3CF65] text-white'
                      : 'border-transparent text-[#BFA8E2] hover:text-white'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 2-Column Square Room Grid (3-4 cols on desktop) */}
        {displayedRooms.length === 0 ? (
          <div className="rounded-3xl bg-[#180A33]/80 border border-white/10 p-10 text-center space-y-3">
            <Sparkles className="w-8 h-8 text-[#F3CF65] mx-auto" />
            <p className="text-sm font-semibold text-white">
              {topTab === 'mine' ? 'No rooms in this list yet' : 'No rooms matched your filter'}
            </p>
            <button
              type="button"
              onClick={() => {
                if (topTab === 'mine') setTopTab('hot');
                else {
                  setCategoryFilter('All');
                  setSearchQuery('');
                }
              }}
              className="min-h-[42px] px-5 rounded-xl bg-[#9333EA] text-white text-xs font-bold"
            >
              Browse Hot Rooms
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {displayedRooms.map((room) => {
              const isVipRoom = room.category === 'VIP Lounge';
              const isCurrent = activeRoomId === room.id;
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => onJoinRoom(room)}
                  className="text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CF65] rounded-2xl"
                >
                  <div
                    className={`relative aspect-square rounded-2xl overflow-hidden shadow-xl transition-transform group-active:scale-[0.98] ${
                      isVipRoom
                        ? 'ring-2 ring-[#F3CF65] shadow-[#F3CF65]/20'
                        : isCurrent
                          ? 'ring-2 ring-[#E879F9]'
                          : 'border border-white/15'
                    }`}
                  >
                    <RoomThemeBackdrop
                      themeId={room.themeId}
                      customBgUrl={room.customBgUrl}
                      coverUrl={room.coverUrl || resolveRoomCoverUrl(room)}
                      preview
                    />
                    <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/80" />

                    {/* Top Right Live Count Badge */}
                    <div className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-black/55 backdrop-blur-sm flex items-center gap-1 text-[11px] font-bold text-white tabular-nums">
                      <Users className="w-3 h-3 text-[#F3CF65]" />
                      {room.memberCount}
                    </div>

                    {/* Top Left Category/VIP/Lock */}
                    <div className="absolute top-2 left-2 flex items-center gap-1">
                      {room.isPrivate && (
                        <span className="p-1 rounded-lg bg-black/55 text-[#F3CF65]">
                          <Lock className="w-3 h-3" />
                        </span>
                      )}
                      {isVipRoom && (
                        <span className="px-1.5 py-0.5 rounded-md bg-gradient-to-r from-[#D4AF37] to-[#F59E0B] text-[#09080D] text-[10px] font-extrabold">
                          VIP
                        </span>
                      )}
                    </div>

                    {/* Center Stage Emblem if no custom bg photo */}
                    {!room.customBgUrl && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="w-16 h-16 rounded-full bg-white/10 backdrop-blur-sm border border-[#F3CF65]/40 flex items-center justify-center shadow-2xl">
                          <span className="font-display text-lg font-bold text-[#F3CF65]">
                            {room.name.slice(0, 2).toUpperCase()}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Bottom Overlay inside Square */}
                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1 text-[10px] text-[#F5E8FF]/90">
                      <span className="font-mono-num font-semibold text-[#F3CF65] truncate">
                        ID:{room.roomNumber || room.id.replace(/^lounge-/, '').slice(0, 6)}
                      </span>
                      {room.isPlayingMusic && <Music2 className="w-3 h-3 text-[#F3CF65] shrink-0" />}
                    </div>
                  </div>

                  {/* Title Below Card */}
                  <div className="pt-2 px-0.5 space-y-0.5">
                    <div className="text-xs sm:text-sm font-bold text-white truncate">
                      {room.name}
                    </div>
                    <div className="text-[11px] text-[#BFA8E2] truncate">
                      {room.hostName} · {room.speakerCount}/{room.maxSeats} seats
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {user && canManageBanners && (
        <HomeBannerManagerModal
          open={bannerManagerOpen}
          user={user}
          onClose={() => setBannerManagerOpen(false)}
          onBannersChanged={(enabled) => {
            setBanners(enabled);
            setBannerIdx(0);
          }}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
