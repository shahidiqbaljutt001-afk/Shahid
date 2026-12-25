import React, { useEffect, useRef, useState } from 'react';
import { Bot, RotateCcw, Target, Users } from 'lucide-react';
import { playCueStrikeSfx, playLoseSfx, playPocketBallSfx, playWinSfx } from '../../services/sfx';
import { wsClient } from '../../services/wsClient';
import type { GameRoomSnapshot } from '../../shared/types';
import type { SoloGameProps } from './gameShared';

interface Pool8BallGameProps extends SoloGameProps {
  roomSnapshot?: GameRoomSnapshot | null;
  currentUserId?: string;
  onSendRoomAction?: (action: Record<string, unknown>) => void;
}

interface PoolBall {
  num: number; // 0 = cue, 1-7 solid, 8 = eight, 9-15 stripe
  x: number;
  y: number;
  vx: number;
  vy: number;
  pocketed: boolean;
  color: string;
}

const W = 620;
const H = 340;
const RAIL = 26;
const BALL_R = 10.5;
const POCKET_R = 17.5;

const POCKETS: [number, number][] = [
  [RAIL + 6, RAIL + 6],
  [W / 2, RAIL + 2],
  [W - RAIL - 6, RAIL + 6],
  [RAIL + 6, H - RAIL - 6],
  [W / 2, H - RAIL - 2],
  [W - RAIL - 6, H - RAIL - 6],
];

const BALL_COLORS: Record<number, string> = {
  0: '#FFFDF7',
  1: '#FACC15',
  2: '#2563EB',
  3: '#DC2626',
  4: '#7C3AED',
  5: '#F97316',
  6: '#16A34A',
  7: '#991B1B',
  8: '#111118',
  9: '#FACC15',
  10: '#2563EB',
  11: '#DC2626',
  12: '#7C3AED',
  13: '#F97316',
  14: '#16A34A',
  15: '#991B1B',
};

function createRackBalls(): PoolBall[] {
  const balls: PoolBall[] = [
    { num: 0, x: 165, y: H / 2, vx: 0, vy: 0, pocketed: false, color: BALL_COLORS[0] },
  ];
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
  const startX = 430;
  const startY = H / 2;
  const dx = BALL_R * 1.82;
  const dy = BALL_R * 2.1;
  let k = 0;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col <= row; col++) {
      const num = order[k++];
      balls.push({
        num,
        x: startX + row * dx,
        y: startY + (col - row / 2) * dy,
        vx: 0,
        vy: 0,
        pocketed: false,
        color: BALL_COLORS[num],
      });
    }
  }
  return balls;
}

export const Pool8BallGame: React.FC<Pool8BallGameProps> = ({
  onComplete,
  roomSnapshot,
  currentUserId,
  onSendRoomAction,
}) => {
  const isOnline = Boolean(roomSnapshot && roomSnapshot.gameId === 'pool_8ball' && roomSnapshot.status !== 'waiting');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballsRef = useRef<PoolBall[]>(createRackBalls());
  const movingRef = useRef(false);
  const aimAngleRef = useRef(0);
  const powerRef = useRef(70);
  const dragAimRef = useRef(false);
  const shotMetaRef = useRef<{ shooterTurn: number; pocketedNums: number[]; scratched: boolean }>({
    shooterTurn: 0,
    pocketedNums: [],
    scratched: false,
  });

  const [turnIndex, setTurnIndex] = useState(0);
  const [assignments, setAssignments] = useState<[string | null, string | null]>([null, null]);
  const [ballInHand, setBallInHand] = useState(false);
  const [powerPct, setPowerPct] = useState(70);
  const [winnerText, setWinnerText] = useState<string | null>(null);
  const [statusText, setStatusText] = useState('Aim cue along the emerald felt and strike!');

  const p0Id = isOnline && roomSnapshot ? roomSnapshot.players[0]?.userId : 'you';
  const p1Id = isOnline && roomSnapshot ? roomSnapshot.players[1]?.userId : 'ai';
  const myTurnIndex = isOnline && roomSnapshot ? roomSnapshot.players.findIndex((p) => p.userId === currentUserId) : 0;
  const activeOnlineTurn = isOnline && roomSnapshot ? Number((roomSnapshot.state as { turnIndex?: number }).turnIndex ?? 0) : turnIndex;
  const isMyTurn = !winnerText && !movingRef.current && (isOnline ? activeOnlineTurn === myTurnIndex : turnIndex === 0);

  useEffect(() => {
    powerRef.current = powerPct;
  }, [powerPct]);

  const resetSoloPool = () => {
    ballsRef.current = createRackBalls();
    movingRef.current = false;
    aimAngleRef.current = 0;
    setTurnIndex(0);
    setAssignments([null, null]);
    setBallInHand(false);
    setWinnerText(null);
    setStatusText('Break shot ready! Aim on table & tap Shoot.');
  };

  useEffect(() => {
    if (!isOnline || !roomSnapshot) return;
    const s = roomSnapshot.state as {
      turnIndex?: number;
      boardState?: PoolBall[] | null;
      assignments?: Record<string, 'solid' | 'stripe' | null>;
      ballInHand?: boolean;
    };
    if (Array.isArray(s.boardState) && !movingRef.current) {
      ballsRef.current = s.boardState.map((b) => ({ ...b }));
    }
    if (typeof s.turnIndex === 'number') setTurnIndex(s.turnIndex);
    if (s.assignments) setAssignments([s.assignments[p0Id] || null, s.assignments[p1Id] || null]);
    if (typeof s.ballInHand === 'boolean') setBallInHand(s.ballInHand);
    setStatusText(roomSnapshot.lastActionText);
    if (roomSnapshot.winnerName) setWinnerText(`${roomSnapshot.winnerName} wins!`);
  }, [isOnline, roomSnapshot, p0Id, p1Id]);

  useEffect(() => {
    if (!isOnline) return;
    const unsub = wsClient.subscribe((ev) => {
      if (ev.type === 'gameroom:shot' && ev.roomId === roomSnapshot?.id && ev.shooterId !== currentUserId) {
        const shot = ev.shot as { vx: number; vy: number; cx?: number; cy?: number } | undefined;
        if (!shot) return;
        const cue = ballsRef.current.find((b) => b.num === 0);
        if (cue) {
          cue.pocketed = false;
          if (typeof shot.cx === 'number') cue.x = shot.cx;
          if (typeof shot.cy === 'number') cue.y = shot.cy;
          cue.vx = shot.vx;
          cue.vy = shot.vy;
          movingRef.current = true;
          playCueStrikeSfx(0.75);
        }
      }
    });
    return unsub;
  }, [isOnline, roomSnapshot?.id, currentUserId]);

  const strikeCue = (angle: number, pct: number, shooterIdx: number, broadcast = true) => {
    const cue = ballsRef.current.find((b) => b.num === 0);
    if (!cue || cue.pocketed || movingRef.current) return;
    const speed = 4.5 + (Math.max(15, Math.min(100, pct)) / 100) * 14.5;
    cue.vx = Math.cos(angle) * speed;
    cue.vy = Math.sin(angle) * speed;
    movingRef.current = true;
    setBallInHand(false);
    shotMetaRef.current = { shooterTurn: shooterIdx, pocketedNums: [], scratched: false };
    playCueStrikeSfx(pct / 100);

    if (isOnline && broadcast && onSendRoomAction) {
      onSendRoomAction({
        kind: 'shoot',
        shot: { cx: cue.x, cy: cue.y, vx: cue.vx, vy: cue.vy },
      });
    }
  };

  // AI Shot Finder
  useEffect(() => {
    if (winnerText || movingRef.current) return;
    const botTurn = isOnline
      ? Boolean(roomSnapshot?.players[activeOnlineTurn]?.isBot && roomSnapshot.hostId === currentUserId)
      : turnIndex === 1;
    if (!botTurn) return;

    const timer = setTimeout(() => {
      if (movingRef.current) return;
      const cue = ballsRef.current.find((b) => b.num === 0);
      if (!cue) return;
      if (cue.pocketed) {
        cue.pocketed = false;
        cue.x = 165;
        cue.y = H / 2;
      }

      const myGroup = assignments[activeOnlineTurn];
      const remainingGroup = ballsRef.current.filter((b) => {
        if (b.pocketed || b.num === 0 || b.num === 8) return false;
        if (myGroup === 'solid') return b.num < 8;
        if (myGroup === 'stripe') return b.num > 8;
        return true;
      });
      const targetPool = remainingGroup.length > 0 ? remainingGroup : ballsRef.current.filter((b) => b.num === 8 && !b.pocketed);
      if (targetPool.length === 0) return;

      let bestAngle = 0;
      let bestScore = Infinity;
      for (const b of targetPool) {
        for (const [px, py] of POCKETS) {
          const toPocketAngle = Math.atan2(py - b.y, px - b.x);
          const ghostX = b.x - Math.cos(toPocketAngle) * (BALL_R * 2);
          const ghostY = b.y - Math.sin(toPocketAngle) * (BALL_R * 2);
          const cutDiff = Math.abs(Math.atan2(ghostY - cue.y, ghostX - cue.x) - toPocketAngle);
          const d = Math.hypot(px - b.x, py - b.y) + cutDiff * 90;
          if (d < bestScore) {
            bestScore = d;
            bestAngle = Math.atan2(ghostY - cue.y, ghostX - cue.x);
          }
        }
      }
      aimAngleRef.current = bestAngle;
      strikeCue(bestAngle, 72, activeOnlineTurn, true);
    }, 800);

    return () => clearTimeout(timer);
  });

  // 60fps Billiard Physics + Render Loop
  useEffect(() => {
    let raf = 0;
    const step = () => {
      const balls = ballsRef.current;

      if (movingRef.current) {
        let anyMoving = false;
        const meta = shotMetaRef.current;

        // Sub-step twice per frame for crisp zero-tunneling collisions
        for (let sub = 0; sub < 2; sub++) {
          for (const b of balls) {
            if (b.pocketed) continue;
            b.x += b.vx * 0.5;
            b.y += b.vy * 0.5;
            b.vx *= 0.991;
            b.vy *= 0.991;
            if (Math.abs(b.vx) < 0.05 && Math.abs(b.vy) < 0.05) {
              b.vx = 0;
              b.vy = 0;
            } else {
              anyMoving = true;
            }

            if (b.x - BALL_R < RAIL) {
              b.x = RAIL + BALL_R;
              b.vx = Math.abs(b.vx) * 0.88;
            } else if (b.x + BALL_R > W - RAIL) {
              b.x = W - RAIL - BALL_R;
              b.vx = -Math.abs(b.vx) * 0.88;
            }
            if (b.y - BALL_R < RAIL) {
              b.y = RAIL + BALL_R;
              b.vy = Math.abs(b.vy) * 0.88;
            } else if (b.y + BALL_R > H - RAIL) {
              b.y = H - RAIL - BALL_R;
              b.vy = -Math.abs(b.vy) * 0.88;
            }

            for (const [px, py] of POCKETS) {
              if (Math.hypot(b.x - px, b.y - py) < POCKET_R) {
                b.pocketed = true;
                b.vx = 0;
                b.vy = 0;
                playPocketBallSfx();
                if (b.num === 0) meta.scratched = true;
                else meta.pocketedNums.push(b.num);
                break;
              }
            }
          }

          for (let i = 0; i < balls.length; i++) {
            const a = balls[i];
            if (a.pocketed) continue;
            for (let j = i + 1; j < balls.length; j++) {
              const b = balls[j];
              if (b.pocketed) continue;
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const dist = Math.hypot(dx, dy);
              const minD = BALL_R * 2;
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
                  const imp = rel * 0.94;
                  a.vx -= imp * nx;
                  a.vy -= imp * ny;
                  b.vx += imp * nx;
                  b.vy += imp * ny;
                }
              }
            }
          }
        }

        if (!anyMoving) {
          movingRef.current = false;
          const shooter = meta.shooterTurn;
          const opp = shooter === 0 ? 1 : 0;
          let nextAssign: [string | null, string | null] = [...assignments];
          const nonEightPocketed = meta.pocketedNums.filter((n) => n !== 8);

          if (!nextAssign[0] && nonEightPocketed.length > 0) {
            const first = nonEightPocketed[0];
            nextAssign[shooter] = first < 8 ? 'solid' : 'stripe';
            nextAssign[opp] = first < 8 ? 'stripe' : 'solid';
            setAssignments(nextAssign);
          }

          const myGroup = nextAssign[shooter];
          const remainingGroup = balls.filter((b) => {
            if (b.pocketed || b.num === 0 || b.num === 8) return false;
            return myGroup === 'solid' ? b.num < 8 : myGroup === 'stripe' ? b.num > 8 : true;
          }).length;

          let winIdx: number | null = null;
          if (meta.pocketedNums.includes(8)) {
            // 8-ball pocketed: wins only if no group balls remain AND no scratch!
            winIdx = !meta.scratched && remainingGroup === 0 ? shooter : opp;
          }

          const cue = balls.find((b) => b.num === 0);
          if (meta.scratched && cue) {
            cue.pocketed = false;
            cue.x = 165;
            cue.y = H / 2;
          }

          const pocketedOwn = nonEightPocketed.some((n) =>
            myGroup === 'solid' ? n < 8 : myGroup === 'stripe' ? n > 8 : true
          );
          const keepTurn = !meta.scratched && pocketedOwn;
          const nextTurn = keepTurn ? shooter : opp;
          setTurnIndex(nextTurn);
          setBallInHand(meta.scratched);

          const summary =
            winIdx !== null
              ? `8-Ball match complete!`
              : meta.scratched
                ? 'Cue scratch! Ball-in-hand awarded to opponent.'
                : keepTurn
                  ? 'Nice pot! Continue your break.'
                  : 'Turn passed.';
          setStatusText(summary);

          if (isOnline && onSendRoomAction && roomSnapshot) {
            const isLocal = shooter === myTurnIndex || (roomSnapshot.players[shooter]?.isBot && roomSnapshot.hostId === currentUserId);
            if (isLocal) {
              const winnerId = winIdx !== null ? roomSnapshot.players[winIdx]?.userId : null;
              onSendRoomAction({
                kind: 'sync-turn',
                boardState: balls,
                assignments: { [p0Id]: nextAssign[0], [p1Id]: nextAssign[1] },
                ballInHand: meta.scratched,
                nextTurnIndex: nextTurn,
                winnerId,
                summary,
              });
            }
          } else if (winIdx !== null) {
            const playerWon = winIdx === 0;
            setWinnerText(playerWon ? 'You Won 8 Ball Pool!' : 'Royal AI Won!');
            if (playerWon) playWinSfx();
            else playLoseSfx();
            onComplete({ won: playerWon, summary: playerWon ? 'Won 8 Ball Pool vs AI' : 'Lost 8 Ball Pool' });
          }
        }
      }

      // Render Pool Table
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        ctx.clearRect(0, 0, W, H);
        // Mahogany rails
        ctx.fillStyle = '#3E1F14';
        ctx.fillRect(0, 0, W, H);
        // Gold rail sights
        ctx.fillStyle = '#F3CF65';
        for (let sx = 95; sx <= W - 95; sx += 110) {
          ctx.beginPath(); ctx.arc(sx, RAIL / 2, 2.5, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(sx, H - RAIL / 2, 2.5, 0, Math.PI * 2); ctx.fill();
        }

        // Emerald cloth
        const feltGrad = ctx.createRadialGradient(W / 2, H / 2, 30, W / 2, H / 2, 320);
        feltGrad.addColorStop(0, '#107D4F');
        feltGrad.addColorStop(1, '#084D30');
        ctx.fillStyle = feltGrad;
        ctx.fillRect(RAIL, RAIL, W - RAIL * 2, H - RAIL * 2);

        // Head string baulk line
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(165, RAIL);
        ctx.lineTo(165, H - RAIL);
        ctx.stroke();

        // 6 Pockets
        for (const [px, py] of POCKETS) {
          ctx.beginPath();
          ctx.arc(px, py, POCKET_R, 0, Math.PI * 2);
          ctx.fillStyle = '#09070F';
          ctx.fill();
          ctx.strokeStyle = '#D4AF37';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Aiming Trajectory & Cue Stick
        const cue = balls.find((b) => b.num === 0);
        if (cue && !cue.pocketed && isMyTurn && !movingRef.current) {
          const ang = aimAngleRef.current;
          const cos = Math.cos(ang);
          const sin = Math.sin(ang);

          // Raycast first ball hit for ghost ball preview
          let bestDist = 480;
          let hitBall: PoolBall | null = null;
          for (const b of balls) {
            if (b.pocketed || b.num === 0) continue;
            const dx = b.x - cue.x;
            const dy = b.y - cue.y;
            const proj = dx * cos + dy * sin;
            if (proj <= 0) continue;
            const perp = Math.abs(dx * sin - dy * cos);
            if (perp < BALL_R * 2) {
              const offset = Math.sqrt(Math.max(0, (BALL_R * 2) ** 2 - perp ** 2));
              const hitD = proj - offset;
              if (hitD > 0 && hitD < bestDist) {
                bestDist = hitD;
                hitBall = b;
              }
            }
          }

          const endX = cue.x + cos * bestDist;
          const endY = cue.y + sin * bestDist;

          ctx.save();
          ctx.setLineDash([6, 5]);
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cue.x, cue.y);
          ctx.lineTo(endX, endY);
          ctx.stroke();

          if (hitBall) {
            // Ghost cue ball circle
            ctx.beginPath();
            ctx.arc(endX, endY, BALL_R, 0, Math.PI * 2);
            ctx.strokeStyle = '#F3CF65';
            ctx.stroke();
            // Target ball deflection vector
            const tAng = Math.atan2(hitBall.y - endY, hitBall.x - endX);
            ctx.beginPath();
            ctx.moveTo(hitBall.x, hitBall.y);
            ctx.lineTo(hitBall.x + Math.cos(tAng) * 75, hitBall.y + Math.sin(tAng) * 75);
            ctx.strokeStyle = '#F3CF65';
            ctx.stroke();
          }
          ctx.restore();

          // Cue stick drawn behind cue ball
          const pullBack = 16 + (powerRef.current / 100) * 28;
          ctx.strokeStyle = '#F5DEB3';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(cue.x - cos * pullBack, cue.y - sin * pullBack);
          ctx.lineTo(cue.x - cos * (pullBack + 135), cue.y - sin * (pullBack + 135));
          ctx.stroke();
          ctx.strokeStyle = '#6D28D9';
          ctx.lineWidth = 6.5;
          ctx.beginPath();
          ctx.moveTo(cue.x - cos * (pullBack + 85), cue.y - sin * (pullBack + 85));
          ctx.lineTo(cue.x - cos * (pullBack + 135), cue.y - sin * (pullBack + 135));
          ctx.stroke();
        }

        // Draw 16 Balls
        for (const b of balls) {
          if (b.pocketed) continue;
          ctx.beginPath();
          ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
          ctx.fillStyle = b.num > 8 ? '#FFFDF7' : b.color;
          ctx.fill();

          if (b.num > 8) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
            ctx.clip();
            ctx.fillStyle = b.color;
            ctx.fillRect(b.x - BALL_R, b.y - BALL_R * 0.48, BALL_R * 2, BALL_R * 0.96);
            ctx.restore();
          }

          if (b.num > 0) {
            ctx.beginPath();
            ctx.arc(b.x, b.y, 4.4, 0, Math.PI * 2);
            ctx.fillStyle = '#FFFFFF';
            ctx.fill();
            ctx.fillStyle = '#0B0912';
            ctx.font = 'bold 7px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(b.num), b.x, b.y + 0.5);
          }

          // Specular highlight
          ctx.beginPath();
          ctx.arc(b.x - 3, b.y - 3, 2.3, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.fill();
        }
      }

      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isOnline, isMyTurn, assignments, roomSnapshot, p0Id, p1Id, currentUserId, myTurnIndex, onComplete, onSendRoomAction]);

  const toTableCoords = (cx: number, cy: number): [number, number] => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return [0, 0];
    return [((cx - rect.left) / rect.width) * W, ((cy - rect.top) / rect.height) * H];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isMyTurn || movingRef.current) return;
    const [tx, ty] = toTableCoords(e.clientX, e.clientY);
    const cue = ballsRef.current.find((b) => b.num === 0);
    if (!cue) return;
    if (ballInHand) {
      cue.x = Math.max(RAIL + BALL_R + 4, Math.min(W - RAIL - BALL_R - 4, tx));
      cue.y = Math.max(RAIL + BALL_R + 4, Math.min(H - RAIL - BALL_R - 4, ty));
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    dragAimRef.current = true;
    aimAngleRef.current = Math.atan2(ty - cue.y, tx - cue.x);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragAimRef.current) return;
    const [tx, ty] = toTableCoords(e.clientX, e.clientY);
    const cue = ballsRef.current.find((b) => b.num === 0);
    if (cue) {
      aimAngleRef.current = Math.atan2(ty - cue.y, tx - cue.x);
    }
  };

  const handlePointerUp = () => {
    dragAimRef.current = false;
  };

  const remainingSolids = ballsRef.current.filter((b) => !b.pocketed && b.num >= 1 && b.num <= 7).length;
  const remainingStripes = ballsRef.current.filter((b) => !b.pocketed && b.num >= 9 && b.num <= 15).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161224] border border-[#D4AF37]/30 text-xs font-bold text-[#F3CF65]">
            {isOnline ? <Users className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
            {isOnline ? 'Online 8 Ball Pool' : '8 Ball Pool vs AI'}
          </span>
          <span className="text-xs text-[#E6DDF7] tabular-nums">
            Solids left: <strong>{remainingSolids}</strong> · Stripes left: <strong>{remainingStripes}</strong>
          </span>
        </div>

        {!isOnline && (
          <button
            type="button"
            onClick={resetSoloPool}
            className="min-h-[36px] px-3 rounded-lg bg-[#161224] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Re-Rack
          </button>
        )}
      </div>

      {/* Billiard Table Canvas */}
      <div className="w-full rounded-2xl overflow-hidden border-2 border-[#D4AF37]/60 shadow-2xl">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-auto block cursor-crosshair select-none touch-none"
        />
      </div>

      {/* Shot Power & Strike Controls */}
      <div className="p-3 rounded-2xl bg-[#161224] border border-white/10 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-[#F3CF65]">
            {winnerText || (isMyTurn ? (ballInHand ? 'Tap felt to place Cue Ball & Aim!' : 'Your Turn — Drag on felt to aim') : "Opponent's Turn")}
          </span>
          {assignments[0] && (
            <span className="text-[#C4B5FD]">
              P1: <strong className="uppercase">{assignments[0]}</strong> · P2: <strong className="uppercase">{assignments[1]}</strong>
            </span>
          )}
        </div>
        <p className="text-xs text-[#E6DDF7]">{statusText}</p>

        <div className="flex items-center gap-3">
          <div className="flex-1 flex items-center gap-2">
            <span className="text-[11px] font-semibold text-[#A89EC0] shrink-0">Power {powerPct}%</span>
            <input
              type="range"
              min={20}
              max={100}
              value={powerPct}
              disabled={!isMyTurn}
              onChange={(e) => setPowerPct(Number(e.target.value))}
              className="w-full accent-[#D4AF37] min-h-[36px]"
            />
          </div>
          <button
            type="button"
            disabled={!isMyTurn}
            onClick={() => strikeCue(aimAngleRef.current, powerPct, isOnline ? myTurnIndex : 0, true)}
            className={`min-h-[44px] px-5 rounded-xl font-bold text-sm inline-flex items-center gap-2 shrink-0 ${
              isMyTurn
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] text-[#0B0912] shadow-lg'
                : 'bg-white/10 text-[#A89EC0] cursor-not-allowed'
            }`}
          >
            <Target className="w-4 h-4" />
            Shoot
          </button>
        </div>
      </div>
    </div>
  );
};
