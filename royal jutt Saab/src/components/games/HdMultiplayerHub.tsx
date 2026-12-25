import React, { useEffect, useState } from 'react';
import {
  Bot,
  Clock,
  Coins,
  Crown,
  LogOut,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { fetchGameLeaderboard, fetchLiveGameRooms } from '../../services/api';
import { wsClient } from '../../services/wsClient';
import { GAME_CATALOG } from '../../shared/gameCatalog';
import {
  AVATAR_OPTIONS,
  type GameLeaderboardEntry,
  type GameRecentMatchRecord,
  type GameRoomSnapshot,
  type GameRoomSummary,
  type HdGameId,
  type UserProfile,
} from '../../shared/types';
import { CarromHdGame } from './CarromHdGame';
import { ChessHdGame } from './ChessHdGame';
import { DominoesHdGame } from './DominoesHdGame';
import { LudoHdGame } from './LudoHdGame';
import {
  ColorCrownGame,
  Lucky77Game,
  SnakesLaddersHdGame,
} from './PartyHdGames';
import { Pool8BallGame } from './Pool8BallGame';
import { TeenPattiHdGame } from './TeenPattiHdGame';

interface HdMultiplayerHubProps {
  gameIdFilter?: HdGameId | 'all';
  user: UserProfile;
  onUserUpdated: (u: UserProfile) => void;
  onNotify: (msg: string) => void;
  activeRoom?: GameRoomSnapshot | null;
  onActiveRoomChange?: (room: GameRoomSnapshot | null) => void;
}

const STAKES = [0, 1000, 10000, 50000, 100000];
const HD_GAMES = GAME_CATALOG.filter((g) => g.isFlagshipHd);

export const HdMultiplayerHub: React.FC<HdMultiplayerHubProps> = ({
  gameIdFilter = 'all',
  user,
  onUserUpdated,
  onNotify,
  activeRoom: controlledRoom,
  onActiveRoomChange,
}) => {
  const [rooms, setRooms] = useState<GameRoomSummary[]>([]);
  const [localRoom, setLocalRoom] = useState<GameRoomSnapshot | null>(null);
  const room = controlledRoom !== undefined ? controlledRoom : localRoom;
  const setRoom = (next: GameRoomSnapshot | null) => {
    setLocalRoom(next);
    onActiveRoomChange?.(next);
  };

  const [selectedGame, setSelectedGame] = useState<HdGameId>(
    gameIdFilter === 'all' ? 'ludo_hd' : gameIdFilter
  );
  const [selectedStake, setSelectedStake] = useState<number>(0);
  const [chatText, setChatText] = useState('');
  const [subTab, setSubTab] = useState<'rooms' | 'leaderboard'>('rooms');
  const [leaders, setLeaders] = useState<GameLeaderboardEntry[]>([]);
  const [recentMatches, setRecentMatches] = useState<GameRecentMatchRecord[]>([]);
  const [lbFilter, setLbFilter] = useState<string>(gameIdFilter === 'all' ? 'all' : gameIdFilter);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [autoStartSec, setAutoStartSec] = useState<number | null>(null);

  useEffect(() => {
    if (room?.serverNow) {
      setClockOffsetMs(room.serverNow - Date.now());
    }
  }, [room?.serverNow]);

  useEffect(() => {
    if (!room || room.status !== 'waiting' || !room.autoStartAt) {
      setAutoStartSec(null);
      return;
    }
    const tick = () => {
      const estNow = Date.now() + clockOffsetMs;
      setAutoStartSec(Math.max(0, Math.ceil((room.autoStartAt! - estNow) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [room?.status, room?.autoStartAt, clockOffsetMs]);

  useEffect(() => {
    if (gameIdFilter !== 'all') {
      setSelectedGame(gameIdFilter);
      setLbFilter(gameIdFilter);
    }
  }, [gameIdFilter]);

  const loadRooms = async () => {
    try {
      const list = await fetchLiveGameRooms(gameIdFilter);
      setRooms(list);
    } catch {
      // ignore transient
    }
  };

  const loadLeaderboard = async (filter = lbFilter) => {
    try {
      const data = await fetchGameLeaderboard(filter);
      setLeaders(data.leaders);
      setRecentMatches(data.recentMatches);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadRooms();
    loadLeaderboard(lbFilter);
    const interval = setInterval(loadRooms, 4500);
    return () => clearInterval(interval);
  }, [gameIdFilter, lbFilter]);

  useEffect(() => {
    const unsub = wsClient.subscribe((ev) => {
      if (ev.type === 'gameroom:state' && ev.room) {
        setRoom(ev.room as GameRoomSnapshot);
        loadRooms();
      } else if (ev.type === 'gameroom:left') {
        setRoom(null);
        loadRooms();
      } else if (ev.type === 'gameroom:list' && Array.isArray(ev.rooms)) {
        setRooms(ev.rooms as GameRoomSummary[]);
      }
    });
    return unsub;
  }, []);

  const sendRoomAction = (action: Record<string, unknown>) => {
    wsClient.send({ type: 'gameroom:action', action });
  };

  const handleQuickMatch = () => {
    if (user.coins < selectedStake) {
      onNotify(`Need ${selectedStake.toLocaleString()} coins for this stake.`);
      return;
    }
    wsClient.send({
      type: 'gameroom:quickmatch',
      gameId: selectedGame,
      stakeCoins: selectedStake,
    });
  };

  const handleCreateRoom = () => {
    if (user.coins < selectedStake) {
      onNotify(`Need ${selectedStake.toLocaleString()} coins to create this table.`);
      return;
    }
    wsClient.send({
      type: 'gameroom:create',
      gameId: selectedGame,
      stakeCoins: selectedStake,
      isPrivate: false,
    });
  };

  const handleJoinRoom = (roomId: string, stake: number) => {
    if (user.coins < stake) {
      onNotify(`Need ${stake.toLocaleString()} coins to join this table.`);
      return;
    }
    wsClient.send({ type: 'gameroom:join', roomId });
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    wsClient.send({ type: 'gameroom:chat', text: chatText.trim() });
    setChatText('');
  };

  // Render Active Online Game Room
  if (room) {
    const isHost = room.hostId === user.id;
    const gameMeta = GAME_CATALOG.find((g) => g.id === room.gameId);

    const renderOnlineGameBoard = () => {
      const common = {
        gameId: room.gameId,
        userCoins: user.coins,
        onComplete: () => {},
        user,
        onUserUpdated,
        onNotify,
        roomSnapshot: room,
        currentUserId: user.id,
        onSendRoomAction: sendRoomAction,
      };
      switch (room.gameId) {
        case 'ludo_hd': return <LudoHdGame {...common} />;
        case 'carrom_hd': return <CarromHdGame {...common} />;
        case 'pool_8ball': return <Pool8BallGame {...common} />;
        case 'chess_hd': return <ChessHdGame {...common} />;
        case 'dominoes_hd': return <DominoesHdGame {...common} />;
        case 'teenpatti': return <TeenPattiHdGame {...common} />;
        case 'lucky_77': return <Lucky77Game {...common} />;
        case 'snakes_ladders': return <SnakesLaddersHdGame {...common} />;
        case 'color_crown': return <ColorCrownGame {...common} />;
        default: return null;
      }
    };

    return (
      <div className="space-y-4">
        {/* Room Header */}
        <div className="p-3.5 rounded-2xl bg-[#161224] border border-[#D4AF37]/40 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-display font-bold text-[#F3CF65] truncate">{room.title}</span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#7C3AED]/30 text-[#C4B5FD]">
                {room.status.toUpperCase()}
              </span>
            </div>
            <div className="text-xs text-[#A89EC0] mt-0.5 flex flex-wrap items-center gap-3 tabular-nums">
              <span>{gameMeta?.name}</span>
              <span>Stake: {room.stakeCoins > 0 ? `${room.stakeCoins.toLocaleString()} Coins` : 'Free Practice'}</span>
              {room.potCoins > 0 && <span className="text-[#F3CF65] font-bold">Pot: {room.potCoins.toLocaleString()}</span>}
            </div>
          </div>

          <button
            type="button"
            onClick={() => wsClient.send({ type: 'gameroom:leave' })}
            className="min-h-[40px] px-3.5 rounded-xl bg-rose-600/20 border border-rose-500/40 text-rose-300 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Leave Table
          </button>
        </div>

        {/* Lobby Controls */}
        {room.status === 'waiting' && (
          <div className="p-4 rounded-2xl bg-[#130F1F] border border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="text-xs font-semibold text-[#C4B5FD]">
                  Players Seated ({room.players.length}/{room.maxPlayers})
                </div>
                {autoStartSec !== null && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#2B124C] border border-[#D4AF37]/50 text-[11px] font-mono-num font-bold text-[#F3CF65] inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Auto-starting match in {autoStartSec}s · AI fills empty seats
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {room.players.length < room.maxPlayers && (
                  <button
                    type="button"
                    onClick={() => wsClient.send({ type: 'gameroom:add-bot' })}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#7C3AED] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Bot className="w-4 h-4" />
                    + Add AI Bot
                  </button>
                )}
                {isHost && (
                  <button
                    type="button"
                    onClick={() => wsClient.send({ type: 'gameroom:start' })}
                    className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#0B0912] text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <Play className="w-4 h-4" />
                    Start Match
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {room.players.map((p) => (
                <div
                  key={p.userId}
                  className="p-2.5 rounded-xl bg-[#1A1429] border border-white/10 flex items-center gap-2"
                >
                  <img src={p.avatarUrl || AVATAR_OPTIONS[0].url} alt={p.displayName} className="w-8 h-8 rounded-full object-cover shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{p.displayName}</div>
                    <div className="text-[10px] text-[#F3CF65]">
                      {p.isBot ? 'Royal AI' : p.userId === room.hostId ? 'Table Host' : 'Player'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active Game Play Area */}
        {room.status !== 'waiting' && renderOnlineGameBoard()}

        {/* Finished Rematch Banner */}
        {room.status === 'finished' && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-[#2D1852] to-[#3B2608] border border-[#F3CF65]/60 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-display font-bold text-[#F3CF65]">
                {room.winnerName ? `🏆 ${room.winnerName} Wins!` : 'Match Finished'}
              </div>
              <div className="text-xs text-[#E6DDF7]">{room.lastActionText}</div>
            </div>
            <button
              type="button"
              onClick={() => wsClient.send({ type: 'gameroom:rematch' })}
              className="min-h-[44px] px-5 rounded-xl bg-[#D4AF37] text-[#0B0912] text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              Play Rematch
            </button>
          </div>
        )}

        {/* Live Table Chat */}
        <div className="p-3 rounded-2xl bg-[#120E1D] border border-white/10 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#C4B5FD]">
            <MessageSquare className="w-3.5 h-3.5 text-[#F3CF65]" />
            Table Chat
          </div>
          <div className="max-h-28 overflow-y-auto space-y-1 text-xs">
            {room.chat.map((m) => (
              <div key={m.id} className="text-[#D6CEE8]">
                <strong className="text-[#F3CF65]">{m.displayName}:</strong> {m.text}
              </div>
            ))}
          </div>
          <form onSubmit={handleSendChat} className="flex gap-2">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Say hi to the table..."
              className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#1A1429] border border-white/10 text-xs text-white placeholder-[#766B91] focus:outline-none focus:border-[#D4AF37]"
            />
            <button
              type="submit"
              className="min-h-[40px] px-3.5 rounded-xl bg-[#7C3AED] text-white text-xs font-bold inline-flex items-center gap-1"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Lobby Browser + Quick Match + Leaderboards
  return (
    <div className="space-y-4">
      {/* Sub-Tabs */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex gap-1 p-1 rounded-xl bg-[#130F1F] border border-white/10">
          <button
            type="button"
            onClick={() => setSubTab('rooms')}
            className={`min-h-[38px] px-4 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${
              subTab === 'rooms' ? 'bg-[#7C3AED] text-white' : 'text-[#A89EC0]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Live Game Rooms ({rooms.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('leaderboard');
              loadLeaderboard(lbFilter);
            }}
            className={`min-h-[38px] px-4 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${
              subTab === 'leaderboard' ? 'bg-[#D4AF37] text-[#0B0912]' : 'text-[#A89EC0]'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            HD Leaderboards
          </button>
        </div>

        <button
          type="button"
          onClick={() => (subTab === 'rooms' ? loadRooms() : loadLeaderboard(lbFilter))}
          className="min-h-[36px] px-3 rounded-xl bg-[#161224] border border-white/10 text-xs font-semibold text-[#C4B5FD] inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {subTab === 'rooms' ? (
        <div className="space-y-4">
          {/* Quick Match & Create Table Controls */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-[#1C1430] to-[#110C1D] border border-[#D4AF37]/30 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {gameIdFilter === 'all' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#A89EC0] mb-1">Select HD Game</label>
                  <select
                    value={selectedGame}
                    onChange={(e) => setSelectedGame(e.target.value as HdGameId)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0D0A16] border border-white/15 text-xs font-bold text-white"
                  >
                    {HD_GAMES.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.playersLabel})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className={gameIdFilter !== 'all' ? 'sm:col-span-2' : ''}>
                <label className="block text-[11px] font-semibold text-[#A89EC0] mb-1">Table Entry Stake</label>
                <div className="flex flex-wrap gap-1.5">
                  {STAKES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSelectedStake(st)}
                      className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border ${
                        selectedStake === st
                          ? 'bg-[#D4AF37] text-[#0B0912] border-white'
                          : 'bg-[#0D0A16] text-[#F3CF65] border-white/10'
                      }`}
                    >
                      {st === 0 ? 'Free' : `${st >= 1000 ? `${st / 1000}K` : st}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleQuickMatch}
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#0B0912] font-extrabold text-sm inline-flex items-center justify-center gap-2"
              >
                <Zap className="w-4 h-4" />
                Quick Match
              </button>
              <button
                type="button"
                onClick={handleCreateRoom}
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white font-bold text-sm inline-flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Create Table
              </button>
            </div>
          </div>

          {/* Open Live Tables List */}
          {rooms.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[#130F1F] border border-white/10 text-center space-y-2">
              <p className="text-sm font-semibold text-white">No open tables right now</p>
              <p className="text-xs text-[#9C92B6]">Tap Quick Match or Create Table above — you can invite friends or tap + Add AI Bot!</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {rooms.map((r) => {
                const gm = GAME_CATALOG.find((g) => g.id === r.gameId);
                return (
                  <div
                    key={r.id}
                    className="p-4 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/25 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#F3CF65] truncate">{r.title}</span>
                        <span className="text-[11px] font-semibold text-[#C4B5FD]">{r.status}</span>
                      </div>
                      <div className="text-xs text-[#A89EC0] mt-1 flex flex-wrap gap-2 tabular-nums">
                        <span>{gm?.name}</span>
                        <span>· {r.playerCount + r.botCount}/{r.maxPlayers} Seated</span>
                        <span>· {r.stakeCoins > 0 ? `${r.stakeCoins.toLocaleString()} Coins` : 'Free'}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={r.status !== 'waiting' || r.playerCount + r.botCount >= r.maxPlayers}
                      onClick={() => handleJoinRoom(r.id, r.stakeCoins)}
                      className="w-full min-h-[42px] rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#0B0912] text-xs font-extrabold disabled:opacity-40"
                    >
                      {r.status === 'waiting' ? 'Join Table' : 'In Progress'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setLbFilter('all')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold shrink-0 ${
                lbFilter === 'all' ? 'bg-[#D4AF37] text-[#0B0912]' : 'bg-[#161224] text-[#C4B5FD]'
              }`}
            >
              All Games
            </button>
            {HD_GAMES.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setLbFilter(g.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-bold shrink-0 ${
                  lbFilter === g.id ? 'bg-[#7C3AED] text-white' : 'bg-[#161224] text-[#C4B5FD]'
                }`}
              >
                {g.name}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/25 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-display font-bold text-[#F3CF65]">
                <Crown className="w-4 h-4" />
                Top Arena Champions
              </div>
              {leaders.length === 0 ? (
                <p className="text-xs text-[#9C92B6] py-4 text-center">Play matches to claim #1 on the leaderboard!</p>
              ) : (
                <div className="space-y-2">
                  {leaders.map((l, idx) => (
                    <div
                      key={l.userId}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#191429] border border-white/5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 text-center text-xs font-black text-[#F3CF65]">#{idx + 1}</span>
                        <img src={l.avatarUrl || AVATAR_OPTIONS[0].url} alt={l.displayName} className="w-8 h-8 rounded-full object-cover shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{l.displayName}</div>
                          <div className="text-[10px] text-[#A89EC0]">{l.wins} Wins · {l.xp} XP</div>
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-1 text-xs font-mono-num font-bold text-[#F3CF65] shrink-0">
                        <Coins className="w-3.5 h-3.5" />
                        {l.totalCoinsWon.toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-[#130F1F] border border-white/10 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-display font-bold text-[#C4B5FD]">
                <Trophy className="w-4 h-4 text-[#F3CF65]" />
                Recent Match Results
              </div>
              {recentMatches.length === 0 ? (
                <p className="text-xs text-[#9C92B6] py-4 text-center">No recent matches recorded yet.</p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {recentMatches.map((m) => (
                    <div key={m.id} className="p-2.5 rounded-xl bg-[#191429] border border-white/5 text-xs space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#F3CF65] uppercase">{m.gameType.replace('_', ' ')}</span>
                        {m.rewardCoins > 0 && (
                          <span className="font-mono-num text-emerald-400 font-bold">
                            +{m.rewardCoins.toLocaleString()}
                          </span>
                        )}
                      </div>
                      <p className="text-[#D6CEE8]">{m.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
