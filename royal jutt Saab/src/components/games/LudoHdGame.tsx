import React, { useEffect, useMemo, useState } from 'react';
import { Bot, Dices, RotateCcw, Users } from 'lucide-react';
import { playDiceSfx, playLoseSfx, playMoveSfx, playWinSfx } from '../../services/sfx';
import type { GameRoomSnapshot } from '../../shared/types';
import type { SoloGameProps } from './gameShared';

interface LudoHdGameProps extends SoloGameProps {
  roomSnapshot?: GameRoomSnapshot | null;
  currentUserId?: string;
  onSendRoomAction?: (action: Record<string, unknown>) => void;
}

const PERIMETER_CELLS: [number, number][] = [
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0],
  [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7],
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14],
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7],
  [14, 6],
];

const HOME_STRETCH_CELLS: Record<number, [number, number][]> = {
  0: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]],
  1: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
  2: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
  3: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],
};

const YARD_BASES: Record<number, [number, number][]> = {
  0: [[10.8, 1.8], [10.8, 3.8], [12.8, 1.8], [12.8, 3.8]],
  1: [[1.8, 1.8], [1.8, 3.8], [3.8, 1.8], [3.8, 3.8]],
  2: [[1.8, 10.8], [1.8, 12.8], [3.8, 10.8], [3.8, 12.8]],
  3: [[10.8, 10.8], [10.8, 12.8], [12.8, 10.8], [12.8, 12.8]],
};

const SAFE_TRACK = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const COLOR_STYLES = [
  { name: 'Gold', fill: '#F3CF65', stroke: '#926F12', text: '#0B0912', tint: 'rgba(243, 207, 101, 0.25)' },
  { name: 'Violet', fill: '#A855F7', stroke: '#581C87', text: '#FFFFFF', tint: 'rgba(168, 85, 247, 0.25)' },
  { name: 'Emerald', fill: '#10B981', stroke: '#065F46', text: '#FFFFFF', tint: 'rgba(16, 185, 129, 0.25)' },
  { name: 'Crimson', fill: '#F43F5E', stroke: '#9F1239', text: '#FFFFFF', tint: 'rgba(244, 63, 94, 0.25)' },
];

interface LocalPlayer {
  id: string;
  name: string;
  isBot: boolean;
  tokens: [number, number, number, number];
}

function getCornerIndex(playerIndex: number, totalPlayers: number): number {
  if (totalPlayers === 2) return playerIndex === 0 ? 0 : 2;
  return playerIndex % 4;
}

function getGlobalTrackIndex(relPos: number, playerIndex: number, totalPlayers: number): number | null {
  if (relPos < 0 || relPos >= 51) return null;
  const offset = totalPlayers === 2 ? playerIndex * 26 : playerIndex * 13;
  return (relPos + offset) % 52;
}

function getMovable(tokens: number[], roll: number): number[] {
  const res: number[] = [];
  tokens.forEach((p, idx) => {
    if (p === 56) return;
    if (p === -1) {
      if (roll === 6) res.push(idx);
    } else if (p + roll <= 56) {
      res.push(idx);
    }
  });
  return res;
}

export const LudoHdGame: React.FC<LudoHdGameProps> = ({
  onComplete,
  roomSnapshot,
  currentUserId,
  onSendRoomAction,
}) => {
  const isOnline = Boolean(roomSnapshot && roomSnapshot.gameId === 'ludo_hd' && roomSnapshot.status !== 'waiting');

  // Solo vs AI state
  const [playerCount, setPlayerCount] = useState<2 | 4>(2);
  const [players, setPlayers] = useState<LocalPlayer[]>([
    { id: 'you', name: 'You (Gold)', isBot: false, tokens: [-1, -1, -1, -1] },
    { id: 'ai-1', name: 'Royal AI', isBot: true, tokens: [-1, -1, -1, -1] },
  ]);
  const [turnIndex, setTurnIndex] = useState(0);
  const [lastRoll, setLastRoll] = useState<number | null>(null);
  const [canRoll, setCanRoll] = useState(true);
  const [mustMove, setMustMove] = useState(false);
  const [sixStreak, setSixStreak] = useState(0);
  const [winnerName, setWinnerName] = useState<string | null>(null);
  const [statusText, setStatusText] = useState('Tap Roll Dice to start your Ludo HD match!');
  const [rollingAnim, setRollingAnim] = useState(false);

  const resetSoloGame = (count: 2 | 4 = playerCount) => {
    setPlayerCount(count);
    const list: LocalPlayer[] = [{ id: 'you', name: 'You (Gold)', isBot: false, tokens: [-1, -1, -1, -1] }];
    for (let i = 1; i < count; i++) {
      list.push({
        id: `ai-${i}`,
        name: count === 2 ? 'Royal AI' : `AI ${COLOR_STYLES[i].name}`,
        isBot: true,
        tokens: [-1, -1, -1, -1],
      });
    }
    setPlayers(list);
    setTurnIndex(0);
    setLastRoll(null);
    setCanRoll(true);
    setMustMove(false);
    setSixStreak(0);
    setWinnerName(null);
    setStatusText('Tap Roll Dice to begin!');
  };

  // Resolve unified view state (Online vs Solo AI)
  const view = useMemo(() => {
    if (isOnline && roomSnapshot) {
      const s = roomSnapshot.state as {
        turnIndex?: number;
        tokens?: Record<string, [number, number, number, number]>;
        lastRoll?: number | null;
        canRoll?: boolean;
        mustMove?: boolean;
      };
      const mappedPlayers: LocalPlayer[] = roomSnapshot.players.map((p) => ({
        id: p.userId,
        name: p.displayName,
        isBot: p.isBot,
        tokens: s.tokens?.[p.userId] || [-1, -1, -1, -1],
      }));
      const tIdx = s.turnIndex ?? 0;
      return {
        players: mappedPlayers,
        turnIndex: tIdx,
        lastRoll: s.lastRoll ?? null,
        canRoll: Boolean(s.canRoll),
        mustMove: Boolean(s.mustMove),
        winnerName: roomSnapshot.winnerName,
        statusText: roomSnapshot.lastActionText,
        isMyTurn:
          roomSnapshot.status === 'playing' &&
          mappedPlayers[tIdx]?.id === currentUserId,
      };
    }
    return {
      players,
      turnIndex,
      lastRoll,
      canRoll,
      mustMove,
      winnerName,
      statusText,
      isMyTurn: !winnerName && players[turnIndex]?.id === 'you',
    };
  }, [isOnline, roomSnapshot, currentUserId, players, turnIndex, lastRoll, canRoll, mustMove, winnerName, statusText]);

  const executeSoloRoll = () => {
    if (winnerName || !canRoll) return;
    setRollingAnim(true);
    playDiceSfx();
    setTimeout(() => setRollingAnim(false), 320);

    const roll = Math.floor(Math.random() * 6) + 1;
    setLastRoll(roll);
    const cur = players[turnIndex];

    if (roll === 6 && sixStreak + 1 >= 3) {
      setSixStreak(0);
      setCanRoll(true);
      setMustMove(false);
      setTurnIndex((turnIndex + 1) % players.length);
      setStatusText(`${cur.name} rolled three 6s — turn passed.`);
      return;
    }

    const movable = getMovable(cur.tokens, roll);
    if (movable.length === 0) {
      setSixStreak(0);
      setCanRoll(true);
      setMustMove(false);
      setTurnIndex((turnIndex + 1) % players.length);
      setStatusText(`${cur.name} rolled ${roll} — no legal token moves.`);
      return;
    }

    setSixStreak(roll === 6 ? sixStreak + 1 : 0);
    setCanRoll(false);
    setMustMove(true);
    setStatusText(`${cur.name} rolled ${roll}! Tap a glowing token.`);
  };

  const executeSoloMove = (tokIdx: number) => {
    if (winnerName || !mustMove || lastRoll === null) return;
    const cur = players[turnIndex];
    const movable = getMovable(cur.tokens, lastRoll);
    if (!movable.includes(tokIdx)) return;

    const nextPlayers = players.map((p) => ({ ...p, tokens: [...p.tokens] as [number, number, number, number] }));
    const mover = nextPlayers[turnIndex];
    const oldPos = mover.tokens[tokIdx];
    const nextPos = oldPos === -1 ? 0 : oldPos + lastRoll;
    mover.tokens[tokIdx] = nextPos;
    playMoveSfx();

    let captured: string | null = null;
    const gPos = getGlobalTrackIndex(nextPos, turnIndex, nextPlayers.length);
    if (gPos !== null && !SAFE_TRACK.has(gPos)) {
      nextPlayers.forEach((opp, oIdx) => {
        if (oIdx === turnIndex) return;
        opp.tokens.forEach((opPos, otIdx) => {
          if (getGlobalTrackIndex(opPos, oIdx, nextPlayers.length) === gPos) {
            opp.tokens[otIdx] = -1;
            captured = opp.name;
          }
        });
      });
    }

    setPlayers(nextPlayers);

    if (mover.tokens.every((t) => t === 56)) {
      setWinnerName(mover.name);
      setCanRoll(false);
      setMustMove(false);
      setStatusText(`${mover.name} wins Ludo HD!`);
      if (mover.id === 'you') {
        playWinSfx();
        onComplete({ won: true, summary: `Won ${nextPlayers.length}P Ludo HD vs AI` });
      } else {
        playLoseSfx();
        onComplete({ won: false, summary: `${mover.name} won Ludo HD` });
      }
      return;
    }

    const bonus = lastRoll === 6 || nextPos === 56 || captured !== null;
    if (!bonus) {
      setTurnIndex((turnIndex + 1) % nextPlayers.length);
      setSixStreak(0);
    }
    setCanRoll(true);
    setMustMove(false);
    setStatusText(
      captured
        ? `${mover.name} captured ${captured}'s piece! Bonus roll!`
        : nextPos === 56
          ? `${mover.name} scored Home! Bonus roll!`
          : bonus
            ? `${mover.name} rolled 6 — roll again!`
            : `${mover.name} moved token #${tokIdx + 1}.`
    );
  };

  // AI turn automation in solo mode
  useEffect(() => {
    if (isOnline || winnerName) return;
    const cur = players[turnIndex];
    if (!cur?.isBot) return;

    const timer = setTimeout(() => {
      if (canRoll) {
        executeSoloRoll();
      } else if (mustMove && lastRoll !== null) {
        const movable = getMovable(cur.tokens, lastRoll);
        let best = movable[0] ?? 0;
        let bestScore = -999;
        for (const idx of movable) {
          const pos = cur.tokens[idx];
          const nxt = pos === -1 ? 0 : pos + lastRoll;
          let sc = nxt;
          if (pos === -1) sc += 80;
          if (nxt === 56) sc += 160;
          const gPos = getGlobalTrackIndex(nxt, turnIndex, players.length);
          if (gPos !== null) {
            if (SAFE_TRACK.has(gPos)) sc += 30;
            else {
              players.forEach((opp, oIdx) => {
                if (oIdx === turnIndex) return;
                opp.tokens.forEach((opPos) => {
                  if (getGlobalTrackIndex(opPos, oIdx, players.length) === gPos) sc += 140;
                });
              });
            }
          }
          if (sc > bestScore) {
            bestScore = sc;
            best = idx;
          }
        }
        executeSoloMove(best);
      }
    }, 600);

    return () => clearTimeout(timer);
  });

  const handleRoll = () => {
    if (!view.isMyTurn || !view.canRoll) return;
    if (isOnline && onSendRoomAction) {
      setRollingAnim(true);
      playDiceSfx();
      setTimeout(() => setRollingAnim(false), 320);
      onSendRoomAction({ kind: 'roll' });
    } else {
      executeSoloRoll();
    }
  };

  const handleMoveToken = (tokIdx: number) => {
    if (!view.isMyTurn || !view.mustMove) return;
    if (isOnline && onSendRoomAction) {
      playMoveSfx();
      onSendRoomAction({ kind: 'move', tokenIndex: tokIdx });
    } else {
      executeSoloMove(tokIdx);
    }
  };

  // Compute token pixel centers & stack offsets cleanly
  const renderedTokens = useMemo(() => {
    const cellPx = 40;
    const raw: Array<{
      playerIndex: number;
      tokenIndex: number;
      corner: number;
      x: number;
      y: number;
      key: string;
      movable: boolean;
      finished: boolean;
    }> = [];

    const activePlayer = view.players[view.turnIndex];
    const movableIndices =
      view.isMyTurn && view.mustMove && view.lastRoll !== null && activePlayer
        ? new Set(getMovable(activePlayer.tokens, view.lastRoll))
        : new Set<number>();

    view.players.forEach((p, pIdx) => {
      const corner = getCornerIndex(pIdx, view.players.length);
      p.tokens.forEach((pos, tIdx) => {
        let r = 0;
        let c = 0;
        if (pos === -1) {
          [r, c] = YARD_BASES[corner][tIdx];
        } else if (pos < 51) {
          const gIdx = getGlobalTrackIndex(pos, pIdx, view.players.length) ?? 0;
          [r, c] = PERIMETER_CELLS[gIdx];
        } else {
          const hsIdx = Math.min(5, pos - 51);
          [r, c] = HOME_STRETCH_CELLS[corner][hsIdx];
        }
        raw.push({
          playerIndex: pIdx,
          tokenIndex: tIdx,
          corner,
          x: (c + 0.5) * cellPx,
          y: (r + 0.5) * cellPx,
          key: `${Math.round(r * 10)}:${Math.round(c * 10)}`,
          movable: pIdx === view.turnIndex && movableIndices.has(tIdx),
          finished: pos === 56,
        });
      });
    });

    // Offset overlapping tokens on the same tile
    const buckets = new Map<string, typeof raw>();
    raw.forEach((t) => {
      const arr = buckets.get(t.key) || [];
      arr.push(t);
      buckets.set(t.key, arr);
    });
    const offsets: [number, number][] = [[-7, -7], [7, -7], [-7, 7], [7, 7]];
    buckets.forEach((arr) => {
      if (arr.length > 1) {
        arr.forEach((item, i) => {
          const [ox, oy] = offsets[i % 4];
          item.x += ox;
          item.y += oy;
        });
      }
    });

    return raw;
  }, [view]);

  const activeColor = COLOR_STYLES[getCornerIndex(view.turnIndex, view.players.length)];
  const cell = 40;

  return (
    <div className="space-y-4">
      {/* Mode / Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161224] border border-[#D4AF37]/30 text-xs font-bold text-[#F3CF65]">
            {isOnline ? <Users className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
            {isOnline ? 'Online Ludo Table' : 'vs Royal AI'}
          </span>
          {!isOnline && (
            <div className="flex gap-1">
              {[2, 4].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => resetSoloGame(cnt as 2 | 4)}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold border ${
                    playerCount === cnt
                      ? 'bg-[#D4AF37] text-[#0B0912] border-[#F3CF65]'
                      : 'bg-[#161224] text-[#A89EC0] border-white/10'
                  }`}
                >
                  {cnt}P
                </button>
              ))}
            </div>
          )}
        </div>

        {!isOnline && (
          <button
            type="button"
            onClick={() => resetSoloGame(playerCount)}
            className="min-h-[36px] px-3 rounded-lg bg-[#161224] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            New Match
          </button>
        )}
      </div>

      {/* Player Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {view.players.map((p, idx) => {
          const st = COLOR_STYLES[getCornerIndex(idx, view.players.length)];
          const homeCount = p.tokens.filter((t) => t === 56).length;
          const activeTurn = idx === view.turnIndex && !view.winnerName;
          return (
            <div
              key={p.id}
              className={`p-2 rounded-xl border transition-all ${
                activeTurn ? 'border-[#F3CF65] bg-[#1F1735] shadow-md shadow-[#D4AF37]/15' : 'border-white/10 bg-[#141020]'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: st.fill }} />
                <span className="text-xs font-bold text-white truncate">{p.name}</span>
              </div>
              <div className="text-[11px] text-[#A89EC0] mt-0.5 tabular-nums">Home: {homeCount}/4</div>
            </div>
          );
        })}
      </div>

      {/* Classic 15x15 Ludo Board SVG */}
      <div className="w-full max-w-[460px] mx-auto rounded-2xl overflow-hidden border-2 border-[#D4AF37]/50 bg-[#1A132B] shadow-2xl">
        <svg viewBox="0 0 600 600" className="w-full h-auto block select-none">
          {/* Base grid background */}
          <rect x="0" y="0" width="600" height="600" fill="#1C1530" />

          {/* Perimeter 52 tiles */}
          {PERIMETER_CELLS.map(([r, c], idx) => {
            let fill = '#261E3D';
            if (idx === 0) fill = COLOR_STYLES[0].fill;
            else if (idx === 13) fill = COLOR_STYLES[1].fill;
            else if (idx === 26) fill = COLOR_STYLES[2].fill;
            else if (idx === 39) fill = COLOR_STYLES[3].fill;
            const isSafe = SAFE_TRACK.has(idx);
            return (
              <g key={`p-${idx}`}>
                <rect
                  x={c * cell}
                  y={r * cell}
                  width={cell}
                  height={cell}
                  fill={fill}
                  stroke="#3E3261"
                  strokeWidth="1"
                />
                {isSafe && (
                  <text
                    x={(c + 0.5) * cell}
                    y={(r + 0.65) * cell}
                    textAnchor="middle"
                    fontSize="18"
                    fill={idx % 13 === 0 ? '#0B0912' : '#F3CF65'}
                    opacity="0.85"
                  >
                    ★
                  </text>
                )}
              </g>
            );
          })}

          {/* Colored Home Stretches */}
          {Object.entries(HOME_STRETCH_CELLS).map(([cornerStr, cells]) => {
            const corner = Number(cornerStr);
            const st = COLOR_STYLES[corner];
            return cells.slice(0, 5).map(([r, c], i) => (
              <rect
                key={`hs-${corner}-${i}`}
                x={c * cell}
                y={r * cell}
                width={cell}
                height={cell}
                fill={st.fill}
                fillOpacity="0.82"
                stroke="#120E1D"
                strokeWidth="1"
              />
            ));
          })}

          {/* 4 Corner Yards */}
          {[
            { corner: 1, x: 0, y: 0 },
            { corner: 2, x: 360, y: 0 },
            { corner: 0, x: 0, y: 360 },
            { corner: 3, x: 360, y: 360 },
          ].map(({ corner, x, y }) => {
            const st = COLOR_STYLES[corner];
            return (
              <g key={`yard-${corner}`}>
                <rect x={x} y={y} width={240} height={240} fill={st.fill} stroke="#0B0912" strokeWidth="2" />
                <rect x={x + 28} y={y + 28} width={184} height={184} rx="22" fill="#130E22" stroke="#FFFFFF" strokeOpacity="0.25" strokeWidth="2" />
                {YARD_BASES[corner].map(([r, c], bi) => (
                  <circle
                    key={`base-${corner}-${bi}`}
                    cx={(c + 0.5) * cell}
                    cy={(r + 0.5) * cell}
                    r="16"
                    fill={st.tint}
                    stroke={st.fill}
                    strokeWidth="2.5"
                  />
                ))}
              </g>
            );
          })}

          {/* Center 3x3 Finish Crown */}
          <polygon points="240,240 360,240 300,300" fill={COLOR_STYLES[2].fill} stroke="#0B0912" strokeWidth="1.5" />
          <polygon points="240,240 240,360 300,300" fill={COLOR_STYLES[1].fill} stroke="#0B0912" strokeWidth="1.5" />
          <polygon points="240,360 360,360 300,300" fill={COLOR_STYLES[0].fill} stroke="#0B0912" strokeWidth="1.5" />
          <polygon points="360,240 360,360 300,300" fill={COLOR_STYLES[3].fill} stroke="#0B0912" strokeWidth="1.5" />
          <circle cx="300" cy="300" r="22" fill="#0B0912" stroke="#F3CF65" strokeWidth="2.5" />
          <text x="300" y="307" textAnchor="middle" fontSize="20">👑</text>

          {/* Player Tokens */}
          {renderedTokens.map((t) => {
            const st = COLOR_STYLES[t.corner];
            return (
              <g
                key={`${t.playerIndex}-${t.tokenIndex}`}
                onClick={() => t.movable && handleMoveToken(t.tokenIndex)}
                style={{ cursor: t.movable ? 'pointer' : 'default' }}
              >
                {t.movable && (
                  <circle
                    cx={t.x}
                    cy={t.y}
                    r="18"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="3"
                    strokeDasharray="4 3"
                  />
                )}
                <circle
                  cx={t.x}
                  cy={t.y}
                  r={t.finished ? 10 : 13.5}
                  fill={st.fill}
                  stroke={t.movable ? '#FFFFFF' : '#0B0912'}
                  strokeWidth={t.movable ? '3' : '2'}
                />
                <circle cx={t.x - 3.5} cy={t.y - 3.5} r="3.5" fill="#FFFFFF" fillOpacity="0.45" />
                <text
                  x={t.x}
                  y={t.y + 4}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="800"
                  fill={st.text}
                >
                  {t.tokenIndex + 1}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Roll + Quick Token Controls (Android friendly) */}
      <div className="p-3 rounded-2xl bg-[#161224] border border-white/10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold" style={{ color: activeColor.fill }}>
              {view.winnerName ? `🏆 ${view.winnerName} Wins!` : `${view.players[view.turnIndex]?.name || 'Player'}'s Turn`}
            </p>
            <p className="text-xs text-[#E6DDF7] mt-0.5">{view.statusText}</p>
          </div>

          <button
            type="button"
            disabled={!view.isMyTurn || !view.canRoll || Boolean(view.winnerName)}
            onClick={handleRoll}
            className={`min-h-[48px] px-5 rounded-xl font-bold text-sm inline-flex items-center gap-2 transition-transform active:scale-95 ${
              view.isMyTurn && view.canRoll && !view.winnerName
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#0B0912] shadow-lg shadow-[#D4AF37]/25'
                : 'bg-white/10 text-[#A89EC0] cursor-not-allowed'
            }`}
          >
            <Dices className={`w-5 h-5 ${rollingAnim ? 'animate-spin' : ''}`} />
            {view.lastRoll !== null ? `Dice: ${view.lastRoll}` : 'Roll Dice'}
          </button>
        </div>

        {view.isMyTurn && view.mustMove && view.lastRoll !== null && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
            <span className="text-[11px] font-semibold text-[#F3CF65]">Move Token:</span>
            {[0, 1, 2, 3].map((idx) => {
              const activeP = view.players[view.turnIndex];
              const movable = activeP ? getMovable(activeP.tokens, view.lastRoll!).includes(idx) : false;
              const pos = activeP?.tokens[idx] ?? -1;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!movable}
                  onClick={() => handleMoveToken(idx)}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-bold border ${
                    movable
                      ? 'bg-[#7C3AED] text-white border-[#F3CF65] shadow-md'
                      : 'bg-white/5 text-[#6D6485] border-white/5'
                  }`}
                >
                  #{idx + 1} ({pos === -1 ? 'Base' : pos === 56 ? 'Home' : `${pos}/56`})
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
