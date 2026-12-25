import React, { useEffect, useRef, useState } from 'react';
import { Bot, RotateCcw, Users } from 'lucide-react';
import { playCarromStrikeSfx, playLoseSfx, playPocketBallSfx, playWinSfx } from '../../services/sfx';
import { wsClient } from '../../services/wsClient';
import type { GameRoomSnapshot } from '../../shared/types';
import type { SoloGameProps } from './gameShared';

interface CarromHdGameProps extends SoloGameProps {
  roomSnapshot?: GameRoomSnapshot | null;
  currentUserId?: string;
  onSendRoomAction?: (action: Record<string, unknown>) => void;
}

interface CarromPiece {
  id: string;
  kind: 'white' | 'black' | 'queen' | 'striker';
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  pocketed: boolean;
}

const BOARD_SIZE = 460;
const MARGIN = 28;
const POCKET_R = 23;
const COIN_R = 12.5;
const STRIKER_R = 17;

const POCKETS: [number, number][] = [
  [MARGIN + 15, MARGIN + 15],
  [BOARD_SIZE - MARGIN - 15, MARGIN + 15],
  [MARGIN + 15, BOARD_SIZE - MARGIN - 15],
  [BOARD_SIZE - MARGIN - 15, BOARD_SIZE - MARGIN - 15],
];

function createInitialCarromPieces(): CarromPiece[] {
  const cx = BOARD_SIZE / 2;
  const cy = BOARD_SIZE / 2;
  const list: CarromPiece[] = [{ id: 'queen', kind: 'queen', x: cx, y: cy, vx: 0, vy: 0, r: COIN_R, pocketed: false }];

  // Inner ring of 6 alternating coins
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    list.push({
      id: `inner-${i}`,
      kind: i % 2 === 0 ? 'white' : 'black',
      x: cx + Math.cos(a) * (COIN_R * 2.15),
      y: cy + Math.sin(a) * (COIN_R * 2.15),
      vx: 0,
      vy: 0,
      r: COIN_R,
      pocketed: false,
    });
  }
  // Outer ring of 12 coins
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const isWhite = i % 2 === 0;
    list.push({
      id: `outer-${i}`,
      kind: isWhite ? 'white' : 'black',
      x: cx + Math.cos(a) * (COIN_R * 4.2),
      y: cy + Math.sin(a) * (COIN_R * 4.2),
      vx: 0,
      vy: 0,
      r: COIN_R,
      pocketed: false,
    });
  }

  list.push({
    id: 'striker',
    kind: 'striker',
    x: cx,
    y: BOARD_SIZE - 82,
    vx: 0,
    vy: 0,
    r: STRIKER_R,
    pocketed: false,
  });
  return list;
}

export const CarromHdGame: React.FC<CarromHdGameProps> = ({
  onComplete,
  roomSnapshot,
  currentUserId,
  onSendRoomAction,
}) => {
  const isOnline = Boolean(roomSnapshot && roomSnapshot.gameId === 'carrom_hd' && roomSnapshot.status !== 'waiting');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const piecesRef = useRef<CarromPiece[]>(createInitialCarromPieces());
  const movingRef = useRef(false);
  const dragAimRef = useRef<{ active: boolean; curX: number; curY: number }>({ active: false, curX: 0, curY: 0 });
  const shotMetaRef = useRef<{ shooterTurn: number; foul: boolean; pocketedOwn: number; pocketedQueen: boolean }>({
    shooterTurn: 0,
    foul: false,
    pocketedOwn: 0,
    pocketedQueen: false,
  });

  const [strikerX, setStrikerX] = useState(BOARD_SIZE / 2);
  const [turnIndex, setTurnIndex] = useState(0); // 0 = Player 1 (White), 1 = AI/P2 (Black)
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [queenOwner, setQueenOwner] = useState<string>('board'); // 'board' | 'pending:0' | 'pending:1' | 'covered:0' | 'covered:1'
  const [winnerText, setWinnerText] = useState<string | null>(null);
  const [statusText, setStatusText] = useState('Slide striker, then drag back on striker to shoot!');

  const p0Id = isOnline && roomSnapshot ? roomSnapshot.players[0]?.userId : 'you';
  const p1Id = isOnline && roomSnapshot ? roomSnapshot.players[1]?.userId : 'ai';
  const myTurnIndex = isOnline && roomSnapshot ? roomSnapshot.players.findIndex((p) => p.userId === currentUserId) : 0;
  const activeOnlineTurn = isOnline && roomSnapshot ? Number((roomSnapshot.state as { turnIndex?: number }).turnIndex ?? 0) : turnIndex;
  const isMyTurn = !winnerText && !movingRef.current && (isOnline ? activeOnlineTurn === myTurnIndex : turnIndex === 0);

  const resetSoloBoard = () => {
    piecesRef.current = createInitialCarromPieces();
    movingRef.current = false;
    setTurnIndex(0);
    setScores([0, 0]);
    setQueenOwner('board');
    setStrikerX(BOARD_SIZE / 2);
    setWinnerText(null);
    setStatusText('Slide striker & pull back to aim your opening break!');
  };

  // Sync incoming online board snapshot
  useEffect(() => {
    if (!isOnline || !roomSnapshot) return;
    const s = roomSnapshot.state as {
      turnIndex?: number;
      boardState?: CarromPiece[] | null;
      scores?: Record<string, number>;
      queenStatus?: string;
    };
    if (Array.isArray(s.boardState) && !movingRef.current) {
      piecesRef.current = s.boardState.map((p) => ({ ...p }));
    }
    if (typeof s.turnIndex === 'number') setTurnIndex(s.turnIndex);
    if (s.scores) setScores([s.scores[p0Id] || 0, s.scores[p1Id] || 0]);
    if (typeof s.queenStatus === 'string') setQueenOwner(s.queenStatus);
    setStatusText(roomSnapshot.lastActionText);
    if (roomSnapshot.winnerName) setWinnerText(`${roomSnapshot.winnerName} wins!`);
  }, [isOnline, roomSnapshot, p0Id, p1Id]);

  // Listen for live opponent shot animations
  useEffect(() => {
    if (!isOnline) return;
    const unsub = wsClient.subscribe((ev) => {
      if (ev.type === 'gameroom:shot' && ev.roomId === roomSnapshot?.id && ev.shooterId !== currentUserId) {
        const shot = ev.shot as { sx: number; sy: number; vx: number; vy: number } | undefined;
        if (!shot) return;
        const striker = piecesRef.current.find((p) => p.kind === 'striker');
        if (striker) {
          striker.pocketed = false;
          striker.x = shot.sx;
          striker.y = shot.sy;
          striker.vx = shot.vx;
          striker.vy = shot.vy;
          movingRef.current = true;
          playCarromStrikeSfx(0.75);
        }
      }
    });
    return unsub;
  }, [isOnline, roomSnapshot?.id, currentUserId]);

  const placeStrikerForTurn = (tIdx: number) => {
    const striker = piecesRef.current.find((p) => p.kind === 'striker');
    if (!striker) return;
    striker.pocketed = false;
    striker.vx = 0;
    striker.vy = 0;
    striker.x = strikerX;
    striker.y = tIdx === 0 ? BOARD_SIZE - 82 : 82;
  };

  useEffect(() => {
    if (!movingRef.current && !winnerText) {
      placeStrikerForTurn(activeOnlineTurn);
    }
  }, [strikerX, activeOnlineTurn, winnerText]);

  const launchShot = (vx: number, vy: number, shooterIdx: number, broadcast = true) => {
    const striker = piecesRef.current.find((p) => p.kind === 'striker');
    if (!striker || movingRef.current) return;
    striker.pocketed = false;
    striker.vx = vx;
    striker.vy = vy;
    movingRef.current = true;
    shotMetaRef.current = { shooterTurn: shooterIdx, foul: false, pocketedOwn: 0, pocketedQueen: false };
    playCarromStrikeSfx(Math.min(1, Math.hypot(vx, vy) / 18));

    if (isOnline && broadcast && onSendRoomAction) {
      onSendRoomAction({
        kind: 'shoot',
        shot: { sx: striker.x, sy: striker.y, vx, vy },
      });
    }
  };

  // AI Shot solver for Solo mode (or Bot seat)
  useEffect(() => {
    if (winnerText || movingRef.current) return;
    const botTurn = isOnline
      ? Boolean(roomSnapshot?.players[activeOnlineTurn]?.isBot && roomSnapshot.hostId === currentUserId)
      : turnIndex === 1;
    if (!botTurn) return;

    const timer = setTimeout(() => {
      if (movingRef.current) return;
      const striker = piecesRef.current.find((p) => p.kind === 'striker');
      if (!striker) return;
      const targetKind = activeOnlineTurn === 1 ? 'black' : 'white';
      const candidates = piecesRef.current.filter((p) => !p.pocketed && (p.kind === targetKind || p.kind === 'queen'));
      if (candidates.length === 0) return;

      // Pick coin closest to any pocket
      let bestVx = 0;
      let bestVy = 12;
      let bestDist = Infinity;
      for (const c of candidates) {
        for (const [px, py] of POCKETS) {
          const d = Math.hypot(px - c.x, py - c.y);
          if (d < bestDist) {
            bestDist = d;
            const aimX = Math.max(105, Math.min(BOARD_SIZE - 105, c.x));
            striker.x = aimX;
            striker.y = activeOnlineTurn === 1 ? 82 : BOARD_SIZE - 82;
            const dx = c.x - striker.x;
            const dy = c.y - striker.y;
            const len = Math.max(1, Math.hypot(dx, dy));
            const speed = 13 + Math.random() * 3;
            bestVx = (dx / len) * speed;
            bestVy = (dy / len) * speed;
          }
        }
      }
      launchShot(bestVx, bestVy, activeOnlineTurn, true);
    }, 800);

    return () => clearTimeout(timer);
  });

  // Main 60fps Canvas Physics & Render Loop
  useEffect(() => {
    let raf = 0;
    const step = () => {
      const pieces = piecesRef.current;

      if (movingRef.current) {
        let anyMoving = false;
        const meta = shotMetaRef.current;
        const shooterKind = meta.shooterTurn === 0 ? 'white' : 'black';

        for (const p of pieces) {
          if (p.pocketed) continue;
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= 0.982;
          p.vy *= 0.982;
          if (Math.abs(p.vx) < 0.08 && Math.abs(p.vy) < 0.08) {
            p.vx = 0;
            p.vy = 0;
          } else {
            anyMoving = true;
          }

          // Wall bounce
          if (p.x - p.r < MARGIN) {
            p.x = MARGIN + p.r;
            p.vx = Math.abs(p.vx) * 0.85;
          } else if (p.x + p.r > BOARD_SIZE - MARGIN) {
            p.x = BOARD_SIZE - MARGIN - p.r;
            p.vx = -Math.abs(p.vx) * 0.85;
          }
          if (p.y - p.r < MARGIN) {
            p.y = MARGIN + p.r;
            p.vy = Math.abs(p.vy) * 0.85;
          } else if (p.y + p.r > BOARD_SIZE - MARGIN) {
            p.y = BOARD_SIZE - MARGIN - p.r;
            p.vy = -Math.abs(p.vy) * 0.85;
          }

          // Pocket detection
          for (const [px, py] of POCKETS) {
            if (Math.hypot(p.x - px, p.y - py) < POCKET_R - 3) {
              p.pocketed = true;
              p.vx = 0;
              p.vy = 0;
              playPocketBallSfx();
              if (p.kind === 'striker') {
                meta.foul = true;
              } else if (p.kind === shooterKind) {
                meta.pocketedOwn += 1;
              } else if (p.kind === 'queen') {
                meta.pocketedQueen = true;
              }
              break;
            }
          }
        }

        // Elastic pairwise collisions
        for (let i = 0; i < pieces.length; i++) {
          const a = pieces[i];
          if (a.pocketed) continue;
          for (let j = i + 1; j < pieces.length; j++) {
            const b = pieces[j];
            if (b.pocketed) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy);
            const minD = a.r + b.r;
            if (dist > 0 && dist < minD) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (minD - dist) * 0.5;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;

              const dvx = a.vx - b.vx;
              const dvy = a.vy - b.vy;
              const rel = dvx * nx + dvy * ny;
              if (rel > 0) {
                const restitution = 0.92;
                const imp = (rel * restitution);
                a.vx -= imp * nx;
                a.vy -= imp * ny;
                b.vx += imp * nx;
                b.vy += imp * ny;
              }
            }
          }
        }

        if (!anyMoving) {
          movingRef.current = false;
          // Resolve turn & Queen cover rules
          let nextQueen = queenOwner;
          const whiteLeft = pieces.filter((p) => p.kind === 'white' && !p.pocketed).length;
          const blackLeft = pieces.filter((p) => p.kind === 'black' && !p.pocketed).length;

          if (meta.pocketedQueen) {
            nextQueen = meta.pocketedOwn > 0 ? `covered:${meta.shooterTurn}` : `pending:${meta.shooterTurn}`;
          } else if (nextQueen === `pending:${meta.shooterTurn}`) {
            if (meta.pocketedOwn > 0 && !meta.foul) {
              nextQueen = `covered:${meta.shooterTurn}`;
            } else {
              // Return queen to center
              const q = pieces.find((p) => p.kind === 'queen');
              if (q) {
                q.pocketed = false;
                q.x = BOARD_SIZE / 2;
                q.y = BOARD_SIZE / 2;
              }
              nextQueen = 'board';
            }
          }

          if (meta.foul) {
            const returnOne = pieces.find((p) => p.kind === shooterKind && p.pocketed);
            if (returnOne) {
              returnOne.pocketed = false;
              returnOne.x = BOARD_SIZE / 2;
              returnOne.y = BOARD_SIZE / 2;
            }
          }

          const whiteScore = (9 - whiteLeft) + (nextQueen === 'covered:0' ? 3 : 0);
          const blackScore = (9 - blackLeft) + (nextQueen === 'covered:1' ? 3 : 0);
          setScores([whiteScore, blackScore]);
          setQueenOwner(nextQueen);

          const keepTurn = !meta.foul && (meta.pocketedOwn > 0 || meta.pocketedQueen);
          const nextTurn = keepTurn ? meta.shooterTurn : meta.shooterTurn === 0 ? 1 : 0;
          setTurnIndex(nextTurn);

          // Check winner (all 9 of a side pocketed and Queen isn't stranded on board)
          let winIdx: number | null = null;
          if (whiteLeft === 0) winIdx = 0;
          else if (blackLeft === 0) winIdx = 1;

          const striker = pieces.find((p) => p.kind === 'striker');
          if (striker) {
            striker.pocketed = false;
            striker.x = BOARD_SIZE / 2;
            striker.y = nextTurn === 0 ? BOARD_SIZE - 82 : 82;
          }

          const summary =
            winIdx !== null
              ? `${winIdx === 0 ? 'White' : 'Black'} cleared all coins!`
              : meta.foul
                ? 'Striker foul! Coin returned & turn passed.'
                : keepTurn
                  ? 'Great pocket! Shoot again.'
                  : 'Turn passed.';
          setStatusText(summary);

          if (isOnline && onSendRoomAction && roomSnapshot) {
            const isLocalShooter = meta.shooterTurn === myTurnIndex || (roomSnapshot.players[meta.shooterTurn]?.isBot && roomSnapshot.hostId === currentUserId);
            if (isLocalShooter) {
              const winnerId = winIdx !== null ? roomSnapshot.players[winIdx]?.userId : null;
              onSendRoomAction({
                kind: 'sync-turn',
                boardState: pieces,
                scores: { [p0Id]: whiteScore, [p1Id]: blackScore },
                queenStatus: nextQueen,
                nextTurnIndex: nextTurn,
                winnerId,
                summary,
              });
            }
          } else if (winIdx !== null) {
            const playerWon = winIdx === 0;
            setWinnerText(playerWon ? 'You Won Carrom HD!' : 'Royal AI Won!');
            if (playerWon) playWinSfx();
            else playLoseSfx();
            onComplete({
              won: playerWon,
              summary: playerWon ? `Won Carrom HD (${whiteScore}-${blackScore})` : `Lost Carrom HD (${whiteScore}-${blackScore})`,
            });
          }
        }
      }

      // Draw Carrom Board
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        ctx.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);
        // Rosewood frame
        ctx.fillStyle = '#3B1E12';
        ctx.fillRect(0, 0, BOARD_SIZE, BOARD_SIZE);
        // Play surface
        const woodGrad = ctx.createRadialGradient(BOARD_SIZE / 2, BOARD_SIZE / 2, 30, BOARD_SIZE / 2, BOARD_SIZE / 2, 260);
        woodGrad.addColorStop(0, '#F5DFB5');
        woodGrad.addColorStop(1, '#DFBE86');
        ctx.fillStyle = woodGrad;
        ctx.fillRect(MARGIN, MARGIN, BOARD_SIZE - MARGIN * 2, BOARD_SIZE - MARGIN * 2);

        // Center mandala circle
        ctx.strokeStyle = '#7C2D12';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(BOARD_SIZE / 2, BOARD_SIZE / 2, 58, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(BOARD_SIZE / 2, BOARD_SIZE / 2, 16, 0, Math.PI * 2);
        ctx.strokeStyle = '#DC2626';
        ctx.stroke();

        // Top & Bottom Baselines
        [82, BOARD_SIZE - 82].forEach((by) => {
          ctx.strokeStyle = '#581C87';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(100, by - 12);
          ctx.lineTo(BOARD_SIZE - 100, by - 12);
          ctx.moveTo(100, by + 12);
          ctx.lineTo(BOARD_SIZE - 100, by + 12);
          ctx.stroke();
          [100, BOARD_SIZE - 100].forEach((bx) => {
            ctx.beginPath();
            ctx.arc(bx, by, 12, 0, Math.PI * 2);
            ctx.fillStyle = '#DC2626';
            ctx.fill();
          });
        });

        // 4 Corner Pockets
        for (const [px, py] of POCKETS) {
          ctx.beginPath();
          ctx.arc(px, py, POCKET_R, 0, Math.PI * 2);
          ctx.fillStyle = '#0B0912';
          ctx.fill();
          ctx.strokeStyle = '#D4AF37';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Aiming guideline when dragging striker
        const striker = pieces.find((p) => p.kind === 'striker');
        if (dragAimRef.current.active && striker) {
          const dx = striker.x - dragAimRef.current.curX;
          const dy = striker.y - dragAimRef.current.curY;
          const power = Math.min(115, Math.hypot(dx, dy));
          if (power > 8) {
            const angle = Math.atan2(dy, dx);
            ctx.save();
            ctx.setLineDash([6, 5]);
            ctx.strokeStyle = '#7C3AED';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(striker.x, striker.y);
            ctx.lineTo(striker.x + Math.cos(angle) * (power * 2.2), striker.y + Math.sin(angle) * (power * 2.2));
            ctx.stroke();
            ctx.restore();

            ctx.beginPath();
            ctx.arc(striker.x, striker.y, STRIKER_R + 8 + (power / 115) * 14, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(243, 207, 101, 0.8)';
            ctx.lineWidth = 2.5;
            ctx.stroke();
          }
        }

        // Draw Coins & Striker
        for (const p of pieces) {
          if (p.pocketed) continue;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          if (p.kind === 'white') {
            ctx.fillStyle = '#FFFBEB';
            ctx.strokeStyle = '#B45309';
          } else if (p.kind === 'black') {
            ctx.fillStyle = '#1E1B2E';
            ctx.strokeStyle = '#A855F7';
          } else if (p.kind === 'queen') {
            ctx.fillStyle = '#E11D48';
            ctx.strokeStyle = '#F3CF65';
          } else {
            ctx.fillStyle = '#F3CF65';
            ctx.strokeStyle = '#4C1D95';
          }
          ctx.fill();
          ctx.lineWidth = 2.2;
          ctx.stroke();
          // Inner bevel ring
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 0.55, 0, Math.PI * 2);
          ctx.strokeStyle = p.kind === 'black' ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.2)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  });

  const toBoardCoords = (clientX: number, clientY: number): [number, number] => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return [0, 0];
    return [
      ((clientX - rect.left) / rect.width) * BOARD_SIZE,
      ((clientY - rect.top) / rect.height) * BOARD_SIZE,
    ];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isMyTurn || movingRef.current) return;
    const [bx, by] = toBoardCoords(e.clientX, e.clientY);
    const striker = piecesRef.current.find((p) => p.kind === 'striker');
    if (!striker) return;
    if (Math.hypot(bx - striker.x, by - striker.y) <= 65) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragAimRef.current = { active: true, curX: bx, curY: by };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragAimRef.current.active) return;
    const [bx, by] = toBoardCoords(e.clientX, e.clientY);
    dragAimRef.current.curX = bx;
    dragAimRef.current.curY = by;
  };

  const handlePointerUp = () => {
    if (!dragAimRef.current.active) return;
    const striker = piecesRef.current.find((p) => p.kind === 'striker');
    const { curX, curY } = dragAimRef.current;
    dragAimRef.current.active = false;
    if (!striker) return;
    const dx = striker.x - curX;
    const dy = striker.y - curY;
    const pull = Math.hypot(dx, dy);
    if (pull > 12) {
      const clamped = Math.min(115, pull);
      const speed = (clamped / 115) * 19;
      launchShot((dx / pull) * speed, (dy / pull) * speed, isOnline ? myTurnIndex : 0, true);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161224] border border-[#D4AF37]/30 text-xs font-bold text-[#F3CF65]">
            {isOnline ? <Users className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
            {isOnline ? 'Online Carrom PvP' : 'Carrom HD vs AI'}
          </span>
          <span className="text-xs font-semibold text-[#E6DDF7] tabular-nums">
            White: <strong className="text-[#F3CF65]">{scores[0]}</strong> · Black: <strong className="text-[#C4B5FD]">{scores[1]}</strong>
          </span>
        </div>

        {!isOnline && (
          <button
            type="button"
            onClick={resetSoloBoard}
            className="min-h-[36px] px-3 rounded-lg bg-[#161224] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Board
          </button>
        )}
      </div>

      {/* Interactive Physics Board */}
      <div className="w-full max-w-[440px] mx-auto rounded-2xl overflow-hidden border-2 border-[#D4AF37]/60 shadow-2xl">
        <canvas
          ref={canvasRef}
          width={BOARD_SIZE}
          height={BOARD_SIZE}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-auto block cursor-crosshair select-none touch-none"
        />
      </div>

      {/* Baseline Position Slider for Android */}
      <div className="p-3 rounded-2xl bg-[#161224] border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-[#F3CF65]">
            {winnerText || (isMyTurn ? 'Your Shot — Slide & Drag Striker Back' : "Opponent's Turn")}
          </span>
          <span className="text-[#A89EC0]">Queen: {queenOwner === 'board' ? 'On Board' : queenOwner.startsWith('covered') ? 'Covered (+3)' : 'Pending'}</span>
        </div>
        <p className="text-xs text-[#E6DDF7]">{statusText}</p>
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-semibold text-[#A89EC0] shrink-0">Striker Pos</span>
          <input
            type="range"
            min={102}
            max={BOARD_SIZE - 102}
            value={strikerX}
            disabled={!isMyTurn}
            onChange={(e) => setStrikerX(Number(e.target.value))}
            className="w-full accent-[#D4AF37] min-h-[36px]"
          />
        </div>
      </div>
    </div>
  );
};
