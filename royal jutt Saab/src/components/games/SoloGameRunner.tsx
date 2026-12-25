import React, { useState } from 'react';
import { ArrowLeft, Coins, Volume2, VolumeX } from 'lucide-react';
import { completeGame, wagerGame } from '../../services/api';
import { isSfxMuted, setSfxMuted } from '../../services/sfx';
import { GAME_CATALOG } from '../../shared/gameCatalog';
import type { UserProfile } from '../../shared/types';
import {
  BrickBreakerGame,
  FlappyCrownGame,
  Game2048,
  ReactionDuelGame,
  SnakeGame,
  SpaceDefenderGame,
  WhackGoblinGame,
} from './ArcadeGames';
import {
  BaccaratGame,
  BlackjackGame,
  HiLoGame,
  HighCardWarGame,
  VideoPokerGame,
} from './CardTableGames';
import { CarromHdGame } from './CarromHdGame';
import { ChessHdGame } from './ChessHdGame';
import { DominoesHdGame } from './DominoesHdGame';
import { BaccaratLiveGame } from './BaccaratLiveGame';
import { BigEaterGame } from './BigEaterGame';
import { DragonTigerGame } from './DragonTigerGame';
import { FruitWheelGame } from './FruitWheelGame';
import { GreedyLionGame } from './GreedyLionGame';
import { LudoHdGame } from './LudoHdGame';
import {
  ColorCrownGame,
  Lucky77Game,
  SnakesLaddersHdGame,
} from './PartyHdGames';
import { Pool8BallGame } from './Pool8BallGame';
import {
  LightsOutGame,
  MastermindGame,
  MemoryMatchGame,
  MinesweeperGame,
  MiniSudokuGame,
  Puzzle15Game,
  SimonEchoGame,
} from './PuzzleGames';
import { CheckersGame, ConnectFourGame, MancalaGame, NimStonesGame, OthelloGame } from './StrategyGames';
import { TeenPattiLiveGame } from './TeenPattiLiveGame';
import { AutoGameRoundHud } from './AutoGameRoundHud';
import { RoyalGameRound } from './RoyalGameRound';
import {
  HangmanGame,
  MathBlitzGame,
  RockPaperScissorsGame,
  TriviaCrownGame,
  WordleRoyalGame,
} from './WordTriviaGames';

interface SoloGameRunnerProps {
  gameId: string;
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
  onAnnounceWin?: (summary: string) => void;
}

export const SoloGameRunner: React.FC<SoloGameRunnerProps> = ({
  gameId,
  user,
  onUserUpdated,
  onBack,
  onNotify,
  onAnnounceWin,
}) => {
  const item = GAME_CATALOG.find((g) => g.id === gameId);
  const [muted, setMuted] = useState(() => isSfxMuted());

  const toggleSound = () => {
    const next = !muted;
    setSfxMuted(next);
    setMuted(next);
  };

  const handleWager = async (wager: number): Promise<boolean> => {
    try {
      const res = await wagerGame(gameId, wager);
      onUserUpdated(res.user);
      return true;
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Wager failed');
      return false;
    }
  };

  const handleComplete = async (result: {
    won: boolean;
    summary: string;
    wager?: number;
    multiplier?: number;
  }) => {
    try {
      const res = await completeGame({
        gameId,
        won: result.won,
        wager: result.wager,
        multiplier: result.multiplier,
        summary: result.summary,
      });
      onUserUpdated(res.user);
      if (res.awarded > 0) {
        onNotify(`+${res.awarded.toLocaleString()} Royal Coins! ${result.summary}`);
        if (result.won) onAnnounceWin?.(`${result.summary} (+${res.awarded.toLocaleString()} coins)`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save game score');
    }
  };

  const props = {
    gameId,
    userCoins: user.coins,
    onWager: handleWager,
    onComplete: handleComplete,
  };

  const partyProps = {
    ...props,
    user,
    onUserUpdated,
    onNotify,
  };

  const renderGame = () => {
    if (gameId === 'baccarat') {
      return (
        <BaccaratLiveGame
          user={user}
          onUserUpdated={onUserUpdated}
          onNotify={onNotify}
          onAnnounceWin={onAnnounceWin}
          onBack={onBack}
        />
      );
    }
    if (gameId === 'greedylion') {
      return (
        <GreedyLionGame
          user={user}
          onUserUpdated={onUserUpdated}
          onNotify={onNotify}
          onAnnounceWin={onAnnounceWin}
          onBack={onBack}
        />
      );
    }
    if (GAME_CATALOG.some((game) => game.id === gameId)) {
      return (
        <RoyalGameRound
          gameId={gameId}
          onNotify={onNotify}
          onAnnounceWin={onAnnounceWin}
        />
      );
    }

    switch (gameId) {
      case 'ludo_hd': return <LudoHdGame {...props} />;
      case 'carrom_hd': return <CarromHdGame {...props} />;
      case 'pool_8ball': return <Pool8BallGame {...props} />;
      case 'chess_hd': return <ChessHdGame {...props} />;
      case 'dominoes_hd': return <DominoesHdGame {...props} />;
      case 'teenpatti':
        return (
          <TeenPattiLiveGame
            user={user}
            onUserUpdated={onUserUpdated}
            onNotify={onNotify}
            onAnnounceWin={onAnnounceWin}
            onBack={onBack}
          />
        );
      case 'lucky_77': return <Lucky77Game {...partyProps} />;
      case 'snakes_ladders': return <SnakesLaddersHdGame {...partyProps} />;
      case 'color_crown': return <ColorCrownGame {...partyProps} />;
      case 'connect4': return <ConnectFourGame {...props} />;
      case 'othello': return <OthelloGame {...props} />;
      case 'checkers': return <CheckersGame {...props} />;
      case 'nim': return <NimStonesGame {...props} />;
      case 'mancala': return <MancalaGame {...props} />;
      case 'blackjack': return <BlackjackGame {...props} />;
      case 'hilo': return <HiLoGame {...props} />;
      case 'videopoker': return <VideoPokerGame {...props} />;
      case 'baccarat': return <BaccaratGame {...props} />;
      case 'highcard': return <HighCardWarGame {...props} />;
      case 'snake': return <SnakeGame {...props} />;
      case 'brickbreaker': return <BrickBreakerGame {...props} />;
      case 'flappy': return <FlappyCrownGame {...props} />;
      case 'invaders': return <SpaceDefenderGame {...props} />;
      case 'whack': return <WhackGoblinGame {...props} />;
      case 'reaction': return <ReactionDuelGame {...props} />;
      case 'game2048': return <Game2048 {...props} />;
      case 'minesweeper': return <MinesweeperGame {...props} />;
      case 'puzzle15': return <Puzzle15Game {...props} />;
      case 'memory': return <MemoryMatchGame {...props} />;
      case 'lightsout': return <LightsOutGame {...props} />;
      case 'mastermind': return <MastermindGame {...props} />;
      case 'simon': return <SimonEchoGame {...props} />;
      case 'sudoku': return <MiniSudokuGame {...props} />;
      case 'wordle': return <WordleRoyalGame {...props} />;
      case 'hangman': return <HangmanGame {...props} />;
      case 'mathblitz': return <MathBlitzGame {...props} />;
      case 'trivia': return <TriviaCrownGame {...props} />;
      case 'rps': return <RockPaperScissorsGame {...props} />;
      case 'dragontiger':
        return (
          <DragonTigerGame
            coins={user.coins}
            onBalanceChange={(newCoins) => onUserUpdated({ ...user, coins: newCoins })}
            onExit={onBack}
          />
        );
      case 'fruitwheel':
        return (
          <FruitWheelGame
            user={user}
            onUserUpdated={onUserUpdated}
            onNotify={onNotify}
            onAnnounceWin={onAnnounceWin}
          />
        );
      case 'bigeater':
        return (
          <BigEaterGame
            user={user}
            onUserUpdated={onUserUpdated}
            onNotify={onNotify}
            onAnnounceWin={onAnnounceWin}
          />
        );
      default:
        return <p className="text-sm text-[#A89EC0]">Game not found.</p>;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] px-3 rounded-xl bg-[#161224] border border-white/10 hover:border-[#D4AF37]/50 text-xs font-semibold text-white inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            All Games
          </button>
          <div className="min-w-0">
            <h3 className="font-display text-lg font-bold text-[#F3CF65] truncate">{item?.name}</h3>
            <p className="text-xs text-[#A89EC0] truncate">{item?.description}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleSound}
            aria-label={muted ? 'Unmute game sounds' : 'Mute game sounds'}
            className="min-h-[38px] px-2.5 rounded-xl bg-[#161224] border border-white/10 text-xs font-semibold text-[#C4B5FD] inline-flex items-center gap-1.5"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-[#F3CF65]" />}
          </button>
          <div className="flex items-center gap-1.5 text-xs font-mono-num text-[#F3CF65] px-2.5 py-1.5 rounded-xl bg-[#161224] border border-[#D4AF37]/25">
            <Coins className="w-4 h-4" />
            <span>{user.coins.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* Synchronized Auto-Game Round HUD (DragonTiger, FruitWheel, BigEater, JackpotSlot & TeenPatti embed their own full Auto-Spin HUDs) */}
      {!GAME_CATALOG.some((game) => game.id === gameId) && (
          <AutoGameRoundHud
            gameId={gameId}
            user={user}
            onUserUpdated={onUserUpdated}
            onNotify={onNotify}
            onAnnounceWin={onAnnounceWin}
          />
        )}

      <div className="p-3 sm:p-5 rounded-2xl bg-[#0B0912] border border-[#D4AF37]/20">
        {renderGame()}
      </div>
    </div>
  );
};
