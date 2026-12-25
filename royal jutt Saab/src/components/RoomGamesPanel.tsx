import React, { useEffect, useState } from 'react';
import { Clock, Dices, Gamepad2, RotateCcw, Sparkles, Trophy, UserPlus } from 'lucide-react';
import type { LudoGameState, RoomGameState, TicTacToeGameState, UserProfile } from '../shared/types';
import { GAME_CATALOG, type GameCategory } from '../shared/gameCatalog';
import { playDiceSfx, playMoveSfx } from '../services/sfx';
import { AutoGameRoundHud } from './games/AutoGameRoundHud';
import { GameArtworkThumb } from './games/GameArtworkThumb';
import { SoloGameRunner } from './games/SoloGameRunner';
import { LevelProgressCard } from './LevelBadges';
import { DEFAULT_PROGRESSION_SETTINGS, type ProgressionSettings } from '../shared/levels';
import { fetchProgressionConfigApi } from '../services/api';

function useServerCountdown(targetMs?: number | null, serverNow?: number): number | null {
  const [offsetMs, setOffsetMs] = useState(0);
  const [rem, setRem] = useState<number | null>(null);

  useEffect(() => {
    if (typeof serverNow === 'number') {
      setOffsetMs(serverNow - Date.now());
    }
  }, [serverNow]);

  useEffect(() => {
    if (!targetMs) {
      setRem(null);
      return;
    }
    const tick = () => {
      const nowEst = Date.now() + offsetMs;
      setRem(Math.max(0, Math.ceil((targetMs - nowEst) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [targetMs, offsetMs]);

  return rem;
}

interface RoomGamesPanelProps {
  game: RoomGameState;
  user: UserProfile;
  currentUserId: string;
  userCoins: number;
  sendWs: (payload: Record<string, unknown>) => void;
  onUserUpdated: (user: UserProfile) => void;
  onNotify: (msg: string) => void;
}

const COLOR_STYLES: Record<'gold' | 'violet' | 'emerald' | 'crimson', { bg: string; border: string; text: string; label: string }> = {
  gold: { bg: 'bg-[#D4AF37]', border: 'border-[#F3CF65]', text: 'text-[#09080D]', label: 'Gold' },
  violet: { bg: 'bg-[#8B5CF6]', border: 'border-[#C4B5FD]', text: 'text-white', label: 'Violet' },
  emerald: { bg: 'bg-emerald-500', border: 'border-emerald-300', text: 'text-[#09080D]', label: 'Emerald' },
  crimson: { bg: 'bg-rose-500', border: 'border-rose-300', text: 'text-white', label: 'Crimson' },
};

const SAFE_GLOBAL_TILES = new Set([0, 4, 7, 11, 14, 18, 21, 25]);

// Build a clean 8x8 perimeter ring (28 tiles: 0..27) so Ludo board renders crisply on mobile and desktop
function getPerimeterCoord(globalIdx: number): { row: number; col: number } {
  const idx = ((globalIdx % 28) + 28) % 28;
  if (idx <= 7) return { row: 0, col: idx };
  if (idx <= 14) return { row: idx - 7, col: 7 };
  if (idx <= 21) return { row: 7, col: 7 - (idx - 14) };
  return { row: 7 - (idx - 21), col: 0 };
}

export const RoomGamesPanel: React.FC<RoomGamesPanelProps> = ({
  game,
  user,
  currentUserId,
  userCoins,
  sendWs,
  onUserUpdated,
  onNotify,
}) => {
  const [diceChoice, setDiceChoice] = useState<'under' | 'seven' | 'over'>('seven');
  const [diceWager, setDiceWager] = useState<number>(50);
  const [activeSoloId, setActiveSoloId] = useState<string | null>(null);
  const [soloCategory, setSoloCategory] = useState<'All' | GameCategory>('All');
  const [progSettings, setProgSettings] = useState<ProgressionSettings>(DEFAULT_PROGRESSION_SETTINGS);

  useEffect(() => {
    let mounted = true;
    fetchProgressionConfigApi()
      .then((res) => {
        if (mounted && res?.config) setProgSettings(res.config);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  if (game.type === 'none') {
    if (activeSoloId) {
      return (
        <SoloGameRunner
          gameId={activeSoloId}
          user={user}
          onUserUpdated={onUserUpdated}
          onBack={() => setActiveSoloId(null)}
          onNotify={onNotify}
          onAnnounceWin={(summary) => sendWs({ type: 'chat:send', text: `🏆 ${summary}` })}
        />
      );
    }

    const soloGames = GAME_CATALOG.filter(
      (g) => !g.isRoomMultiplayer && (soloCategory === 'All' || g.category === soloCategory)
    );

    return (
      <div className="space-y-4">
        <LevelProgressCard
          type="game"
          totalXp={user.gameXp ?? 0}
          settings={progSettings}
          compact
        />
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gamepad2 className="w-4 h-4 text-[#D4AF37]" />
              <span className="font-display text-sm font-bold text-[#F3CF65]">
                Royal Games ({soloGames.length})
              </span>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#0B0912] rounded-xl border border-white/10 overflow-x-auto max-w-full">
              {(['All', 'HD Arena', 'Arcade'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSoloCategory(cat)}
                  className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap ${
                    soloCategory === cat ? 'bg-[#7C3AED] text-white' : 'text-[#A89EC0] hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setActiveSoloId('dragontiger')}
              className="w-full text-left p-3.5 rounded-2xl bg-gradient-to-r from-[#581C87] via-[#7F1D1D] to-[#1E3A8A] border border-[#FDE047]/70 hover:border-[#FDE047] flex items-center justify-between gap-3 transition-colors sm:col-span-2"
            >
              <div className="flex items-center gap-3 min-w-0">
                <GameArtworkThumb gameId="dragontiger" name="Dragon and Tiger Slot" size="sm" badge="HOT" />
                <div className="min-w-0">
                  <div className="text-sm font-display font-bold text-[#FDE047] truncate">
                    Dragon and Tiger Slot (10s · x45 Tie)
                  </div>
                  <div className="text-[11px] text-[#E9D5FF] truncate">
                    50K–15M Chips · Unlimited Bets · Double 2× · Computer AI
                  </div>
                </div>
              </div>
              <span className="min-h-[36px] px-3 rounded-xl bg-gradient-to-r from-[#FDE047] to-[#F59E0B] text-[#09080D] text-xs font-extrabold inline-flex items-center shrink-0">
                Play
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSoloId('fruitwheel')}
              className="w-full text-left p-3.5 rounded-2xl bg-gradient-to-r from-[#2A1154] via-[#1C0D38] to-[#2B1D0B] border border-[#D4AF37]/50 hover:border-[#F3CF65] flex items-center justify-between gap-3 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <GameArtworkThumb gameId="fruitwheel" name="LUCK 77" size="xs" />
                <div className="min-w-0">
                  <div className="text-sm font-display font-bold text-[#F3CF65] truncate">LUCK 77 (x2 / x8)</div>
                  <div className="text-[11px] text-[#D6CEE8] truncate">10s Auto · Bet 10K – 5M Unlimited</div>
                </div>
              </div>
              <span className="min-h-[36px] px-3 rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-extrabold inline-flex items-center shrink-0">
                Play
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSoloId('baccarat')}
              className="w-full text-left p-3.5 rounded-2xl bg-gradient-to-r from-[#0B3D20] via-[#155E33] to-[#062C16] border border-[#4ADE80]/70 hover:border-[#FDE047] flex items-center justify-between gap-3 transition-colors sm:col-span-2"
            >
              <div className="flex items-center gap-3 min-w-0">
                <GameArtworkThumb gameId="baccarat" name="Baccarat" size="xs" badge="NEW" />
                <div className="min-w-0">
                  <div className="text-sm font-display font-bold text-[#FEF08A] truncate">Baccarat (1:1.95 / 1:9 / 1:11)</div>
                  <div className="text-[11px] text-[#BBF7D0] truncate">15s Live Table · 30K–1.5M Chips · Auto-Bet &amp; Repeat</div>
                </div>
              </div>
              <span className="min-h-[36px] px-3 rounded-xl bg-gradient-to-r from-[#FDE047] to-[#22C55E] text-[#052E16] text-xs font-extrabold inline-flex items-center shrink-0">
                Play
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSoloId('bigeater')}
              className="w-full text-left p-3.5 rounded-2xl bg-gradient-to-r from-[#14532D] via-[#166534] to-[#0F766E] border border-[#4ADE80]/70 hover:border-[#FDE047] flex items-center justify-between gap-3 transition-colors sm:col-span-2"
            >
              <div className="flex items-center gap-3 min-w-0">
                <GameArtworkThumb gameId="bigeater" name="Big Eater" size="xs" />
                <div className="min-w-0">
                  <div className="text-sm font-display font-bold text-[#FEF08A] truncate">Big Eater (5X – 45X)</div>
                  <div className="text-[11px] text-[#DCFCE7] truncate">10s Food Picker · 10K–500K Chips · Unlimited</div>
                </div>
              </div>
              <span className="min-h-[36px] px-3 rounded-xl bg-[#4ADE80] text-[#064E3B] text-xs font-extrabold inline-flex items-center shrink-0">
                Play
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSoloId('greedylion')}
              className="w-full text-left p-3.5 rounded-2xl bg-gradient-to-r from-[#1DA0D4] via-[#E8523A] to-[#B91C1C] border border-[#FDE047]/80 hover:border-white flex items-center justify-between gap-3 transition-colors sm:col-span-2"
            >
              <div className="flex items-center gap-3 min-w-0">
                <GameArtworkThumb gameId="greedylion" name="Greedy Lion" size="xs" badge="NEW" />
                <div className="min-w-0">
                  <div className="text-sm font-display font-bold text-[#FEF08A] truncate">Greedy Lion (×5 – ×45)</div>
                  <div className="text-[11px] text-[#FFF7E6] truncate">20s Ferris Wheel · Salad &amp; Pizza · 30K–1.5M Chips</div>
                </div>
              </div>
              <span className="min-h-[36px] px-3 rounded-xl bg-gradient-to-r from-[#FDE047] to-[#84CC16] text-[#14532D] text-xs font-extrabold inline-flex items-center shrink-0">
                Play
              </span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-80 overflow-y-auto pr-1">
            {soloGames.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setActiveSoloId(g.id)}
                className="text-left p-2.5 rounded-2xl bg-[#0D0A16] border border-white/10 hover:border-[#D4AF37] transition-colors flex flex-col items-center text-center gap-1.5"
              >
                <GameArtworkThumb
                  gameId={g.id}
                  name={g.name}
                  size="sm"
                  badge={g.id === 'dragontiger' ? 'HOT' : g.isFlagshipHd ? 'HD' : null}
                />
                <div className="w-full min-w-0">
                  <div className="text-xs font-bold text-white truncate">{g.name}</div>
                  <div className="text-[10px] font-mono-num text-[#F3CF65] truncate">
                    {g.id === 'dragontiger'
                      ? 'x2 / x45 Tie'
                      : g.id === 'baccarat'
                        ? '1:2 · 1:9 · 1:11'
                        : g.id === 'greedylion'
                          ? '×5 – ×45 Wheel'
                          : g.id === 'fruitwheel'
                            ? 'Up to 8×'
                            : g.wagerOptions
                              ? '10s Auto'
                              : `+${g.rewardCoins}`}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (game.type === 'ludo') {
    return renderLudo(game, currentUserId, sendWs);
  }

  if (game.type === 'tictactoe') {
    return renderTicTacToe(game, currentUserId, sendWs);
  }

  // Dice Arena
  const myBet = game.bets.find((b) => b.userId === currentUserId);
  const diceTargetMs = game.dice ? game.nextRoundAt : game.bettingEndsAt;
  const diceCountdown = useServerCountdown(diceTargetMs, game.serverNow);

  return (
    <div className="space-y-4">
      <AutoGameRoundHud
        gameId="dice"
        user={user}
        onUserUpdated={onUserUpdated}
        onNotify={onNotify}
        onAnnounceWin={(summary) => sendWs({ type: 'chat:send', text: `🎲 ${summary}` })}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-lg font-bold text-[#F3CF65]">
              Royal Dice Arena · Round {game.roundNumber}
            </h3>
            {diceCountdown !== null && (
              <span className="px-2.5 py-0.5 rounded-lg bg-[#2B124C] border border-[#D4AF37]/50 text-[11px] font-mono-num font-bold text-[#F3CF65] inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {game.dice ? `Next Round ${diceCountdown}s` : `Auto-Roll ${diceCountdown}s`}
              </span>
            )}
          </div>
          <p className="text-xs text-[#A89EC0]">{game.lastSummary}</p>
        </div>
        <button
          type="button"
          onClick={() => sendWs({ type: 'game:select', gameType: 'none' })}
          className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-[#C5BCD9]"
        >
          Switch Game
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/20 flex flex-col items-center justify-center min-h-[200px]">
          {game.dice ? (
            <div className="text-center space-y-3">
              <div className="flex items-center justify-center gap-4">
                {game.dice.map((val, i) => (
                  <div
                    key={i}
                    className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#F3CF65] to-[#B68B22] text-[#09080D] font-display text-3xl font-bold flex items-center justify-center shadow-lg"
                  >
                    {val}
                  </div>
                ))}
              </div>
              <div className="text-sm font-semibold text-white">
                Total: <span className="font-mono-num text-[#F3CF65] text-lg">{game.total}</span>
                <span className="mx-2 text-[#685F80]">·</span>
                <span className="text-[#C4B5FD]">
                  {game.total! < 7 ? 'Under 7 Wins (2×)' : game.total! === 7 ? 'Lucky 7 Wins (4×)' : 'Over 7 Wins (2×)'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => sendWs({ type: 'game:dice:next' })}
                className="min-h-[44px] px-5 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Next Round
              </button>
            </div>
          ) : (
            <div className="text-center space-y-3 w-full">
              <div className="flex items-center justify-center gap-2">
                {(['under', 'seven', 'over'] as const).map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    disabled={Boolean(myBet)}
                    onClick={() => setDiceChoice(choice)}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      diceChoice === choice
                        ? 'bg-[#D4AF37] border-[#F3CF65] text-[#09080D]'
                        : 'bg-[#161224] border-white/10 text-[#C5BCD9]'
                    } disabled:opacity-60`}
                  >
                    {choice === 'under' ? 'Under 7 (2×)' : choice === 'seven' ? 'Lucky 7 (4×)' : 'Over 7 (2×)'}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-center gap-2">
                {[25, 50, 100, 250].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={Boolean(myBet)}
                    onClick={() => setDiceWager(amt)}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-mono-num font-semibold border ${
                      diceWager === amt
                        ? 'bg-[#7C3AED] border-[#9333EA] text-white'
                        : 'bg-[#161224] border-white/10 text-[#A89EC0]'
                    }`}
                  >
                    {amt}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                {!myBet ? (
                  <button
                    type="button"
                    disabled={userCoins < diceWager}
                    onClick={() => {
                      playMoveSfx();
                      sendWs({ type: 'game:dice:bet', choice: diceChoice, wager: diceWager });
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-sm font-bold disabled:opacity-40"
                  >
                    Place {diceWager} Coin Wager
                  </button>
                ) : (
                  <span className="text-xs text-[#F3CF65] font-medium">
                    Your wager: {myBet.wager} coins on {myBet.choice.toUpperCase()}
                  </span>
                )}

                <button
                  type="button"
                  disabled={game.bets.length === 0}
                  onClick={() => {
                    playDiceSfx();
                    sendWs({ type: 'game:dice:roll' });
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-sm font-bold disabled:opacity-40 inline-flex items-center gap-2"
                >
                  <Dices className="w-4 h-4" />
                  Roll Twin Dice
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 rounded-2xl bg-[#0D0A16] border border-white/10">
          <div className="text-xs font-semibold text-[#B6ACC8] mb-2">Active Wagers ({game.bets.length})</div>
          {game.bets.length === 0 ? (
            <p className="text-xs text-[#685F80] py-6 text-center">No wagers placed yet this round.</p>
          ) : (
            <div className="space-y-2 max-h-44 overflow-y-auto">
              {game.bets.map((b) => (
                <div
                  key={b.userId}
                  className="flex items-center justify-between text-xs py-2 px-3 rounded-xl bg-[#161224]"
                >
                  <span className="font-medium text-white truncate">{b.displayName}</span>
                  <div className="flex items-center gap-3 font-mono-num">
                    <span className="text-[#C4B5FD] uppercase">{b.choice}</span>
                    <span className="text-[#F3CF65]">{b.wager}</span>
                    {b.payout !== null && (
                      <span className={b.payout > 0 ? 'text-emerald-400 font-bold' : 'text-[#685F80]'}>
                        {b.payout > 0 ? `+${b.payout}` : '0'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

function renderLudo(game: LudoGameState, currentUserId: string, sendWs: (p: Record<string, unknown>) => void) {
  const myIndex = game.players.findIndex((p) => p.userId === currentUserId);
  const isMyTurn = game.status === 'playing' && myIndex === game.turnIndex;
  const myPlayer = myIndex >= 0 ? game.players[myIndex] : null;
  const bothInBase = myPlayer ? myPlayer.tokens[0] === -1 && myPlayer.tokens[1] === -1 : false;

  const isTokenMovable = (tokIdx: number) => {
    if (!isMyTurn || !game.mustMove || !game.lastRoll || !myPlayer) return false;
    const step = myPlayer.tokens[tokIdx];
    if (step === 32) return false;
    if (step === -1) return game.lastRoll === 6 || (bothInBase && game.lastRoll === 1);
    return step + game.lastRoll <= 32;
  };

  // Build 8x8 cells map for outer perimeter + center
  const cells: Array<{ row: number; col: number; globalIdx: number | null }> = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      let globalIdx: number | null = null;
      for (let g = 0; g < 28; g++) {
        const coord = getPerimeterCoord(g);
        if (coord.row === r && coord.col === c) {
          globalIdx = g;
          break;
        }
      }
      cells.push({ row: r, col: c, globalIdx });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-lg font-bold text-[#F3CF65]">Royal Ludo Blitz</h3>
            {game.status === 'lobby' && game.autoStartAt && (
              <span className="px-2.5 py-0.5 rounded-lg bg-[#2B124C] border border-[#D4AF37]/50 text-[11px] font-mono-num font-bold text-[#F3CF65]">
                Auto-Start {Math.max(0, Math.ceil((game.autoStartAt - (game.serverNow || Date.now())) / 1000))}s
              </span>
            )}
          </div>
          <p className="text-xs text-[#A89EC0]">{game.lastActionText}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => sendWs({ type: 'game:select', gameType: 'ludo' })}
            className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-[#C5BCD9]"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => sendWs({ type: 'game:select', gameType: 'none' })}
            className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-[#C5BCD9]"
          >
            Switch Game
          </button>
        </div>
      </div>

      {game.status === 'lobby' && (
        <div className="p-4 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/20 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {myIndex === -1 && game.players.length < 4 && (
              <button
                type="button"
                onClick={() => sendWs({ type: 'game:ludo:join' })}
                className="min-h-[44px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-sm font-bold"
              >
                Join Table
              </button>
            )}
            {game.players.length < 4 && (
              <button
                type="button"
                onClick={() => sendWs({ type: 'game:ludo:add-bot' })}
                className="min-h-[44px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                Add Royal Bot
              </button>
            )}
            {game.players.length >= 2 && (
              <button
                type="button"
                onClick={() => sendWs({ type: 'game:ludo:start' })}
                className="min-h-[44px] px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#09080D] text-sm font-bold"
              >
                Start Match (+150 Coins)
              </button>
            )}
          </div>
          <p className="text-xs text-[#9C92B6]">
            Rules: Roll 6 (or 1 when both tokens are in base) to launch. Roll 6 or capture a rival for a bonus roll. First to move both tokens 28 tiles + 4 home steps wins!
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Ludo Track Board */}
        <div className="lg:col-span-7 bg-[#0D0A16] border border-[#D4AF37]/25 rounded-2xl p-3">
          <div className="grid grid-cols-8 gap-1 aspect-square max-w-[360px] mx-auto relative">
            {cells.map(({ row, col, globalIdx }) => {
              // Center 6x6 arena displays player status & dice
              if (row >= 1 && row <= 6 && col >= 1 && col <= 6) {
                if (row === 1 && col === 1) {
                  return (
                    <div
                      key={`${row}-${col}`}
                      className="col-span-6 row-span-6 rounded-xl bg-[#151024] border border-[#7C3AED]/30 p-3 flex flex-col items-center justify-center text-center gap-2"
                    >
                      {game.status === 'finished' ? (
                        <>
                          <Trophy className="w-8 h-8 text-[#F3CF65]" />
                          <div className="font-display text-base font-bold text-[#F3CF65]">{game.winnerName} Wins!</div>
                          <button
                            type="button"
                            onClick={() => sendWs({ type: 'game:select', gameType: 'ludo' })}
                            className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold"
                          >
                            Play Again
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="text-xs text-[#A89EC0]">
                            {game.players[game.turnIndex]
                              ? `Turn: ${game.players[game.turnIndex].displayName}`
                              : 'Waiting for players'}
                          </div>
                          <div className="w-14 h-14 rounded-2xl bg-[#09080D] border border-[#D4AF37]/40 flex items-center justify-center font-display text-2xl font-bold text-[#F3CF65]">
                            {game.lastRoll ?? '🎲'}
                          </div>
                          {isMyTurn && game.canRoll && (
                            <button
                              type="button"
                              onClick={() => {
                                playDiceSfx();
                                sendWs({ type: 'game:ludo:roll' });
                              }}
                              className="min-h-[44px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold"
                            >
                              Roll Dice
                            </button>
                          )}
                          {isMyTurn && game.mustMove && (
                            <div className="text-xs font-semibold text-[#F3CF65]">Tap Token 1 or 2 below</div>
                          )}
                        </>
                      )}
                    </div>
                  );
                }
                return null;
              }

              const isSafe = globalIdx !== null && SAFE_GLOBAL_TILES.has(globalIdx);
              const tokensHere: Array<{ color: keyof typeof COLOR_STYLES; label: string }> = [];
              game.players.forEach((p, pIdx) => {
                p.tokens.forEach((step, tIdx) => {
                  if (step >= 0 && step <= 27 && (pIdx * 7 + step) % 28 === globalIdx) {
                    tokensHere.push({ color: p.color, label: `${tIdx + 1}` });
                  }
                });
              });

              return (
                <div
                  key={`${row}-${col}`}
                  className={`rounded-md border flex items-center justify-center relative text-[10px] ${
                    isSafe
                      ? 'bg-[#21193A] border-[#D4AF37]/40 text-[#D4AF37]'
                      : 'bg-[#120E1D] border-white/10 text-[#685F80]'
                  }`}
                >
                  {tokensHere.length === 0 && isSafe && <span>★</span>}
                  {tokensHere.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-0.5">
                      {tokensHere.map((tok, i) => (
                        <span
                          key={i}
                          className={`w-4 h-4 rounded-full ${COLOR_STYLES[tok.color].bg} ${COLOR_STYLES[tok.color].text} text-[9px] font-bold flex items-center justify-center shadow`}
                        >
                          {tok.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Player Cards & Interactive Token Controls */}
        <div className="lg:col-span-5 space-y-2.5">
          {game.players.map((p, idx) => {
            const style = COLOR_STYLES[p.color];
            const activeTurn = game.status === 'playing' && game.turnIndex === idx;
            const isMe = p.userId === currentUserId;
            return (
              <div
                key={p.userId}
                className={`p-3 rounded-xl border transition-colors ${
                  activeTurn ? 'bg-[#1C1630] border-[#D4AF37]' : 'bg-[#0D0A16] border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-3 h-3 rounded-full shrink-0 ${style.bg}`} />
                    <span className="text-sm font-semibold text-white truncate">
                      {p.displayName} {isMe ? '(You)' : ''}
                    </span>
                  </div>
                  <span className="text-xs font-mono-num text-[#B6ACC8]">
                    {p.tokens.filter((t) => t === 32).length}/2 Home
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {p.tokens.map((step, tIdx) => {
                    const movable = isMe && isTokenMovable(tIdx);
                    const statusText =
                      step === -1 ? 'In Base' : step === 32 ? 'Finished' : step >= 28 ? `Home ${step - 27}/4` : `Tile ${step}/27`;
                    return (
                      <button
                        key={tIdx}
                        type="button"
                        disabled={!movable}
                        onClick={() => {
                          playMoveSfx();
                          sendWs({ type: 'game:ludo:move', tokenIndex: tIdx });
                        }}
                        className={`min-h-[44px] px-2.5 rounded-lg text-xs font-semibold border transition-all flex items-center justify-between ${
                          movable
                            ? 'bg-[#D4AF37] border-[#F3CF65] text-[#09080D] animate-pulse'
                            : 'bg-[#161224] border-white/10 text-[#A89EC0]'
                        } disabled:cursor-default`}
                      >
                        <span>Token {tIdx + 1}</span>
                        <span className="font-mono-num">{statusText}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function renderTicTacToe(game: TicTacToeGameState, currentUserId: string, sendWs: (p: Record<string, unknown>) => void) {
  const n = game.mode === '5x5' ? 5 : 3;
  const myIndex = game.players.findIndex((p) => p.userId === currentUserId);
  const isMyTurn = game.status === 'playing' && myIndex === game.turnIndex;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-lg font-bold text-[#F3CF65]">
              Crown Connect · {game.mode === '5x5' ? '5×5 (4 in a row)' : '3×3 Blitz'}
            </h3>
            {game.status === 'lobby' && game.autoStartAt && (
              <span className="px-2.5 py-0.5 rounded-lg bg-[#2B124C] border border-[#D4AF37]/50 text-[11px] font-mono-num font-bold text-[#F3CF65]">
                Auto-Start {Math.max(0, Math.ceil((game.autoStartAt - (game.serverNow || Date.now())) / 1000))}s
              </span>
            )}
          </div>
          <p className="text-xs text-[#A89EC0]">
            {game.status === 'lobby'
              ? `Waiting for 2 players (${game.players.length}/2)`
              : game.status === 'finished'
              ? game.isDraw
                ? 'Draw match — try a rematch!'
                : `${game.winnerName} wins +${game.rewardCoins} Royal Coins!`
              : `Turn: ${game.players[game.turnIndex]?.displayName} (${game.players[game.turnIndex]?.symbol})`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => sendWs({ type: 'game:select', gameType: 'tictactoe', mode: game.mode === '5x5' ? '3x3' : '5x5' })}
            className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-[#C5BCD9]"
          >
            {game.mode === '5x5' ? 'Try 3×3' : 'Try 5×5'}
          </button>
          <button
            type="button"
            onClick={() => sendWs({ type: 'game:select', gameType: 'none' })}
            className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-[#C5BCD9]"
          >
            Switch Game
          </button>
        </div>
      </div>

      {game.status === 'lobby' && (
        <div className="flex flex-wrap items-center gap-2">
          {myIndex === -1 && game.players.length < 2 && (
            <button
              type="button"
              onClick={() => sendWs({ type: 'game:ttt:join' })}
              className="min-h-[44px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-sm font-bold"
            >
              Take Player Seat
            </button>
          )}
          {game.players.length < 2 && (
            <button
              type="button"
              onClick={() => sendWs({ type: 'game:ttt:add-bot' })}
              className="min-h-[44px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              Challenge Royal Bot
            </button>
          )}
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-center gap-6 justify-center">
        <div
          className={`grid gap-2 bg-[#0D0A16] p-3 rounded-2xl border border-[#D4AF37]/25 ${
            n === 5 ? 'grid-cols-5 max-w-[320px]' : 'grid-cols-3 max-w-[260px]'
          } w-full`}
        >
          {game.board.map((cell, idx) => {
            const isWinCell = game.winningLine?.includes(idx);
            const canClick = isMyTurn && cell === null;
            return (
              <button
                key={idx}
                type="button"
                disabled={!canClick}
                onClick={() => {
                  playMoveSfx();
                  sendWs({ type: 'game:ttt:move', cellIndex: idx });
                }}
                className={`aspect-square min-h-[44px] rounded-xl border text-xl font-bold flex items-center justify-center transition-all ${
                  isWinCell
                    ? 'bg-[#D4AF37]/25 border-[#F3CF65] scale-[1.03]'
                    : cell !== null
                    ? 'bg-[#19132B] border-[#7C3AED]/40'
                    : canClick
                    ? 'bg-[#120E1E] border-white/10 hover:border-[#D4AF37]/60'
                    : 'bg-[#120E1E] border-white/5 opacity-80'
                }`}
              >
                {cell === 0 ? '👑' : cell === 1 ? '💎' : ''}
              </button>
            );
          })}
        </div>

        <div className="space-y-3 w-full sm:w-56">
          {game.players.map((p, idx) => (
            <div
              key={p.userId}
              className={`p-3 rounded-xl border flex items-center justify-between ${
                game.status === 'playing' && game.turnIndex === idx
                  ? 'bg-[#1C1630] border-[#D4AF37]'
                  : 'bg-[#0D0A16] border-white/10'
              }`}
            >
              <span className="text-sm font-medium text-white truncate">{p.displayName}</span>
              <span className="text-lg">{p.symbol}</span>
            </div>
          ))}

          {game.status === 'finished' && (
            <button
              type="button"
              onClick={() => sendWs({ type: 'game:select', gameType: 'tictactoe', mode: game.mode })}
              className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
