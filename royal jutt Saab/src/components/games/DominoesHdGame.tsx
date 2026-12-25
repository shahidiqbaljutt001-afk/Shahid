import React, { useEffect, useMemo, useState } from 'react';
import { Bot, Layers, RotateCcw, Users } from 'lucide-react';
import { playDominoTapSfx, playLoseSfx, playWinSfx } from '../../services/sfx';
import type { GameRoomSnapshot } from '../../shared/types';
import type { SoloGameProps } from './gameShared';

interface DominoesHdGameProps extends SoloGameProps {
  roomSnapshot?: GameRoomSnapshot | null;
  currentUserId?: string;
  onSendRoomAction?: (action: Record<string, unknown>) => void;
}

type Tile = [number, number];

const PIP_COORDS: Record<number, [number, number][]> = {
  0: [],
  1: [[15, 15]],
  2: [[8, 8], [22, 22]],
  3: [[8, 8], [15, 15], [22, 22]],
  4: [[8, 8], [22, 8], [8, 22], [22, 22]],
  5: [[8, 8], [22, 8], [15, 15], [8, 22], [22, 22]],
  6: [[8, 7], [22, 7], [8, 15], [22, 15], [8, 23], [22, 23]],
};

const DominoTileGraphic: React.FC<{
  tile: Tile;
  horizontal?: boolean;
  highlight?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}> = ({ tile, horizontal = false, highlight = false, disabled = false, onClick }) => {
  const [a, b] = tile;
  const isDouble = a === b;
  const renderPips = (val: number, ox: number, oy: number) =>
    PIP_COORDS[val]?.map(([px, py], idx) => (
      <circle key={idx} cx={ox + px} cy={oy + py} r="2.6" fill={val === 6 ? '#D4AF37' : '#130D21'} />
    ));

  if (horizontal && !isDouble) {
    return (
      <svg width="64" height="32" viewBox="0 0 64 32" className="shrink-0 drop-shadow">
        <rect x="1" y="1" width="62" height="30" rx="5" fill="#FBF8F1" stroke="#D4AF37" strokeWidth="1.8" />
        <line x1="32" y1="4" x2="32" y2="28" stroke="#9F8EBD" strokeWidth="1.5" />
        {renderPips(a, 1, 1)}
        {renderPips(b, 33, 1)}
      </svg>
    );
  }

  return (
    <button
      type="button"
      disabled={!onClick || disabled}
      onClick={onClick}
      className={`shrink-0 rounded-lg transition-transform active:scale-95 ${
        highlight ? 'ring-2 ring-[#F3CF65] -translate-y-1 shadow-lg shadow-[#D4AF37]/30' : ''
      } ${disabled && onClick ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      <svg width="36" height="68" viewBox="0 0 36 68" className="block">
        <rect
          x="1.5"
          y="1.5"
          width="33"
          height="65"
          rx="6"
          fill="#FBF8F1"
          stroke={highlight ? '#F3CF65' : '#9F8EBD'}
          strokeWidth={highlight ? '2.5' : '1.5'}
        />
        <line x1="5" y1="34" x2="31" y2="34" stroke="#9F8EBD" strokeWidth="1.5" />
        {renderPips(a, 3, 2)}
        {renderPips(b, 3, 35)}
      </svg>
    </button>
  );
};

function createShuffledDominoSet(): Tile[] {
  const set: Tile[] = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) set.push([a, b]);
  }
  for (let i = set.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [set[i], set[j]] = [set[j], set[i]];
  }
  return set;
}

export const DominoesHdGame: React.FC<DominoesHdGameProps> = ({
  onComplete,
  roomSnapshot,
  currentUserId,
  onSendRoomAction,
}) => {
  const isOnline = Boolean(roomSnapshot && roomSnapshot.gameId === 'dominoes_hd' && roomSnapshot.status !== 'waiting');

  const [playerHand, setPlayerHand] = useState<Tile[]>([]);
  const [aiHand, setAiHand] = useState<Tile[]>([]);
  const [boneyard, setBoneyard] = useState<Tile[]>([]);
  const [chain, setChain] = useState<Tile[]>([]);
  const [turnIndex, setTurnIndex] = useState(0); // 0 = You, 1 = AI
  const [passes, setPasses] = useState(0);
  const [selectedTileIdx, setSelectedTileIdx] = useState<number | null>(null);
  const [winnerText, setWinnerText] = useState<string | null>(null);
  const [statusText, setStatusText] = useState('Tap any domino to open the table!');

  const resetSolo = () => {
    const set = createShuffledDominoSet();
    setPlayerHand(set.slice(0, 7));
    setAiHand(set.slice(7, 14));
    setBoneyard(set.slice(14));
    setChain([]);
    setTurnIndex(0);
    setPasses(0);
    setSelectedTileIdx(null);
    setWinnerText(null);
    setStatusText('Tap a tile from your hand to play!');
  };

  useEffect(() => {
    resetSolo();
  }, []);

  const view = useMemo(() => {
    if (isOnline && roomSnapshot) {
      const s = roomSnapshot.state as {
        turnIndex?: number;
        chain?: Tile[];
        boneyardCount?: number;
        handCounts?: Record<string, number>;
        myHand?: Tile[];
      };
      const tIdx = s.turnIndex ?? 0;
      const mySeat = roomSnapshot.players.findIndex((p) => p.userId === currentUserId);
      return {
        myHand: s.myHand || [],
        chain: s.chain || [],
        boneyardCount: s.boneyardCount ?? 0,
        handCounts: s.handCounts || {},
        turnIndex: tIdx,
        isMyTurn: roomSnapshot.status === 'playing' && tIdx === mySeat,
        winnerName: roomSnapshot.winnerName,
        statusText: roomSnapshot.lastActionText,
      };
    }
    return {
      myHand: playerHand,
      chain,
      boneyardCount: boneyard.length,
      handCounts: { you: playerHand.length, ai: aiHand.length },
      turnIndex,
      isMyTurn: !winnerText && turnIndex === 0,
      winnerName: winnerText,
      statusText,
    };
  }, [isOnline, roomSnapshot, currentUserId, playerHand, aiHand.length, boneyard.length, chain, turnIndex, winnerText, statusText]);

  const leftEnd = view.chain.length > 0 ? view.chain[0][0] : null;
  const rightEnd = view.chain.length > 0 ? view.chain[view.chain.length - 1][1] : null;

  const canPlayOn = (tile: Tile, side: 'left' | 'right'): boolean => {
    if (view.chain.length === 0) return true;
    const open = side === 'left' ? leftEnd : rightEnd;
    return tile[0] === open || tile[1] === open;
  };

  const canPlayAny = (tile: Tile) => canPlayOn(tile, 'left') || canPlayOn(tile, 'right');

  const handleSoloBlockCheck = (nextPasses: number, pHand: Tile[], aHand: Tile[]) => {
    if (nextPasses < 2) return false;
    const pSum = pHand.reduce((s, [a, b]) => s + a + b, 0);
    const aSum = aHand.reduce((s, [a, b]) => s + a + b, 0);
    const won = pSum <= aSum;
    setWinnerText(won ? `Board Locked — You Win (${pSum} vs ${aSum} pips)!` : `Board Locked — AI Wins (${aSum} vs ${pSum} pips)`);
    if (won) playWinSfx();
    else playLoseSfx();
    onComplete({ won, summary: `Dominoes HD block (${pSum} vs ${aSum} pips)` });
    return true;
  };

  const playSoloTile = (tileIndex: number, side: 'left' | 'right') => {
    if (winnerText || turnIndex !== 0) return;
    const tile = playerHand[tileIndex];
    if (!tile || !canPlayOn(tile, side)) return;

    const nextChain = [...chain];
    if (nextChain.length === 0) {
      nextChain.push(tile);
    } else if (side === 'left') {
      const open = nextChain[0][0];
      nextChain.unshift(tile[1] === open ? [tile[0], tile[1]] : [tile[1], tile[0]]);
    } else {
      const open = nextChain[nextChain.length - 1][1];
      nextChain.push(tile[0] === open ? [tile[0], tile[1]] : [tile[1], tile[0]]);
    }

    const nextHand = playerHand.filter((_, i) => i !== tileIndex);
    setChain(nextChain);
    setPlayerHand(nextHand);
    setSelectedTileIdx(null);
    setPasses(0);
    playDominoTapSfx();

    if (nextHand.length === 0) {
      setWinnerText('Domino! You Cleared Your Hand!');
      setStatusText('You played your final tile!');
      playWinSfx();
      onComplete({ won: true, summary: 'Won Dominoes HD vs Royal AI' });
      return;
    }

    setTurnIndex(1);
    setStatusText(`You placed [${tile[0]}|${tile[1]}]. AI's turn...`);
  };

  // AI Turn in Solo Mode
  useEffect(() => {
    if (isOnline || winnerText || turnIndex !== 1) return;
    const timer = setTimeout(() => {
      let currentHand = [...aiHand];
      let currentYard = [...boneyard];
      const currentChain = [...chain];

      const tryFindPlay = (): { idx: number; side: 'left' | 'right'; placed: Tile } | null => {
        if (currentChain.length === 0 && currentHand.length > 0) {
          return { idx: 0, side: 'right', placed: currentHand[0] };
        }
        const l = currentChain[0][0];
        const r = currentChain[currentChain.length - 1][1];
        for (let i = 0; i < currentHand.length; i++) {
          const [a, b] = currentHand[i];
          if (b === l) return { idx: i, side: 'left', placed: [a, b] };
          if (a === l) return { idx: i, side: 'left', placed: [b, a] };
          if (a === r) return { idx: i, side: 'right', placed: [a, b] };
          if (b === r) return { idx: i, side: 'right', placed: [b, a] };
        }
        return null;
      };

      let play = tryFindPlay();
      while (!play && currentYard.length > 0) {
        currentHand.push(currentYard.pop()!);
        play = tryFindPlay();
      }

      if (play) {
        if (currentChain.length === 0 || play.side === 'right') currentChain.push(play.placed);
        else currentChain.unshift(play.placed);
        currentHand = currentHand.filter((_, i) => i !== play!.idx);
        setChain(currentChain);
        setAiHand(currentHand);
        setBoneyard(currentYard);
        setPasses(0);
        playDominoTapSfx();

        if (currentHand.length === 0) {
          setWinnerText('Royal AI Dominoed!');
          setStatusText('AI emptied its hand.');
          playLoseSfx();
          onComplete({ won: false, summary: 'Lost Dominoes HD to AI' });
          return;
        }
        setTurnIndex(0);
        setStatusText(`Royal AI placed [${play.placed[0]}|${play.placed[1]}] (${currentHand.length} tiles left). Your move!`);
      } else {
        setAiHand(currentHand);
        setBoneyard(currentYard);
        const np = passes + 1;
        setPasses(np);
        if (!handleSoloBlockCheck(np, playerHand, currentHand)) {
          setTurnIndex(0);
          setStatusText('Royal AI had no match & passed. Your turn!');
        }
      }
    }, 620);
    return () => clearTimeout(timer);
  });

  const handleTileTap = (idx: number) => {
    if (!view.isMyTurn) return;
    const tile = view.myHand[idx];
    if (!tile || !canPlayAny(tile)) return;

    const fitsLeft = canPlayOn(tile, 'left');
    const fitsRight = canPlayOn(tile, 'right');

    if (view.chain.length === 0 || (fitsLeft && !fitsRight)) {
      if (isOnline && onSendRoomAction) {
        playDominoTapSfx();
        onSendRoomAction({ kind: 'play', tileIndex: idx, side: 'left' });
      } else {
        playSoloTile(idx, 'left');
      }
    } else if (fitsRight && !fitsLeft) {
      if (isOnline && onSendRoomAction) {
        playDominoTapSfx();
        onSendRoomAction({ kind: 'play', tileIndex: idx, side: 'right' });
      } else {
        playSoloTile(idx, 'right');
      }
    } else {
      // Fits both ends: highlight tile so player taps Left or Right End button
      setSelectedTileIdx(selectedTileIdx === idx ? null : idx);
    }
  };

  const handleDraw = () => {
    if (!view.isMyTurn || view.boneyardCount === 0) return;
    if (isOnline && onSendRoomAction) {
      onSendRoomAction({ kind: 'draw' });
    } else {
      const nextYard = [...boneyard];
      const drawn = nextYard.pop()!;
      setBoneyard(nextYard);
      setPlayerHand([...playerHand, drawn]);
      setStatusText(`Drew [${drawn[0]}|${drawn[1]}] from Boneyard (${nextYard.length} left).`);
    }
  };

  const handlePass = () => {
    if (!view.isMyTurn || view.boneyardCount > 0) return;
    if (isOnline && onSendRoomAction) {
      onSendRoomAction({ kind: 'pass' });
    } else {
      const np = passes + 1;
      setPasses(np);
      if (!handleSoloBlockCheck(np, playerHand, aiHand)) {
        setTurnIndex(1);
        setStatusText('You passed. AI thinking...');
      }
    }
  };

  const hasPlayableTile = view.myHand.some(canPlayAny);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161224] border border-[#D4AF37]/30 text-xs font-bold text-[#F3CF65]">
            {isOnline ? <Users className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
            {isOnline ? 'Online Draw Dominoes' : 'Dominoes vs Royal AI'}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-[#C4B5FD]">
            <Layers className="w-3.5 h-3.5 text-[#F3CF65]" />
            Boneyard: <strong>{view.boneyardCount}</strong>
          </span>
        </div>

        {!isOnline && (
          <button
            type="button"
            onClick={resetSolo}
            className="min-h-[36px] px-3 rounded-lg bg-[#161224] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            New Deal
          </button>
        )}
      </div>

      {/* Opponent Tile Counts */}
      <div className="flex flex-wrap gap-2">
        {isOnline && roomSnapshot
          ? roomSnapshot.players.map((p, idx) => (
              <div
                key={p.userId}
                className={`px-3 py-1.5 rounded-xl border text-xs ${
                  idx === view.turnIndex
                    ? 'border-[#F3CF65] bg-[#1F1735] text-[#F3CF65] font-bold'
                    : 'border-white/10 bg-[#141020] text-[#A89EC0]'
                }`}
              >
                {p.displayName}: {view.handCounts[p.userId] ?? 0} tiles
              </div>
            ))
          : (
            <div className="px-3 py-1.5 rounded-xl border border-white/10 bg-[#141020] text-xs text-[#C4B5FD]">
              Royal AI Hand: <strong className="text-[#F3CF65]">{aiHand.length} tiles</strong>
            </div>
          )}
      </div>

      {/* Domino Board Chain */}
      <div className="min-h-[120px] p-4 rounded-2xl bg-gradient-to-br from-[#0F2A24] to-[#0B1B18] border-2 border-[#D4AF37]/40 flex items-center gap-1.5 overflow-x-auto">
        {view.chain.length === 0 ? (
          <p className="w-full text-center text-xs text-emerald-200/70">Table open — play any tile to start the chain</p>
        ) : (
          view.chain.map((tile, i) => (
            <DominoTileGraphic key={`${i}-${tile[0]}-${tile[1]}`} tile={tile} horizontal />
          ))
        )}
      </div>

      {/* Left / Right Choice Strip when tile matches both ends */}
      {selectedTileIdx !== null && view.myHand[selectedTileIdx] && (
        <div className="p-2.5 rounded-xl bg-[#241B3E] border border-[#F3CF65]/50 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#F3CF65]">
            Place [{view.myHand[selectedTileIdx][0]}|{view.myHand[selectedTileIdx][1]}] on which end?
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                if (isOnline && onSendRoomAction) onSendRoomAction({ kind: 'play', tileIndex: selectedTileIdx, side: 'left' });
                else playSoloTile(selectedTileIdx, 'left');
              }}
              className="min-h-[38px] px-3 rounded-lg bg-[#D4AF37] text-[#0B0912] text-xs font-bold"
            >
              Left End ({leftEnd})
            </button>
            <button
              type="button"
              onClick={() => {
                if (isOnline && onSendRoomAction) onSendRoomAction({ kind: 'play', tileIndex: selectedTileIdx, side: 'right' });
                else playSoloTile(selectedTileIdx, 'right');
              }}
              className="min-h-[38px] px-3 rounded-lg bg-[#7C3AED] text-white text-xs font-bold"
            >
              Right End ({rightEnd})
            </button>
          </div>
        </div>
      )}

      {/* Status + Draw/Pass Action Bar */}
      <div className="p-3 rounded-2xl bg-[#161224] border border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-[#F3CF65]">
            {view.winnerName ? `🏆 ${view.winnerName}` : view.isMyTurn ? `Your Turn · Open Ends: ${leftEnd ?? 'Any'} / ${rightEnd ?? 'Any'}` : 'Waiting for opponent...'}
          </p>
          <p className="text-xs text-[#E6DDF7] mt-0.5">{view.statusText}</p>
        </div>
        <div className="flex gap-2">
          {view.isMyTurn && !hasPlayableTile && view.boneyardCount > 0 && (
            <button
              type="button"
              onClick={handleDraw}
              className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#0B0912] text-xs font-bold"
            >
              Draw Tile
            </button>
          )}
          {view.isMyTurn && !hasPlayableTile && view.boneyardCount === 0 && (
            <button
              type="button"
              onClick={handlePass}
              className="min-h-[42px] px-4 rounded-xl bg-rose-600 text-white text-xs font-bold"
            >
              Pass Turn
            </button>
          )}
        </div>
      </div>

      {/* Player Hand */}
      <div className="p-3 rounded-2xl bg-[#120E1D] border border-white/10">
        <div className="text-[11px] font-semibold text-[#A89EC0] mb-2">
          Your Hand ({view.myHand.length} tiles · {view.myHand.reduce((s, [a, b]) => s + a + b, 0)} pips)
        </div>
        <div className="flex flex-wrap gap-2 justify-center">
          {view.myHand.map((tile, idx) => {
            const playable = view.isMyTurn && canPlayAny(tile);
            return (
              <DominoTileGraphic
                key={`${idx}-${tile[0]}-${tile[1]}`}
                tile={tile}
                highlight={playable || selectedTileIdx === idx}
                disabled={!playable}
                onClick={() => handleTileTap(idx)}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
