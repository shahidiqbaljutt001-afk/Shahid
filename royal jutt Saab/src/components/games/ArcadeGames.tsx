import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw } from 'lucide-react';
import { playMoveSfx, playToneSfx, playWinSfx } from '../../services/sfx';
import type { SoloGameProps } from './gameShared';

/* ============================================================================
   12. ROYAL SERPENT (SNAKE)
   ============================================================================ */
export const SnakeGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const SIZE = 14;
  const [snake, setSnake] = useState<[number, number][]>([[7, 7], [7, 6], [7, 5]]);
  const [food, setFood] = useState<[number, number]>([4, 9]);
  const dirRef = useRef<[number, number]>([0, 1]);
  const [running, setRunning] = useState(true);
  const [gameOver, setGameOver] = useState(false);
  const [score, setScore] = useState(0);

  const spawnFood = (occupied: [number, number][]): [number, number] => {
    for (let i = 0; i < 100; i++) {
      const r = Math.floor(Math.random() * SIZE);
      const c = Math.floor(Math.random() * SIZE);
      if (!occupied.some(([sr, sc]) => sr === r && sc === c)) return [r, c];
    }
    return [0, 0];
  };

  const changeDir = (dr: number, dc: number) => {
    const [cr, cc] = dirRef.current;
    if (cr + dr === 0 && cc + dc === 0) return;
    dirRef.current = [dr, dc];
    if (!running && !gameOver) setRunning(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') { e.preventDefault(); changeDir(-1, 0); }
      if (e.key === 'ArrowDown') { e.preventDefault(); changeDir(1, 0); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); changeDir(0, -1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); changeDir(0, 1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [running, gameOver]);

  useEffect(() => {
    if (!running || gameOver) return;
    const timer = window.setInterval(() => {
      setSnake((prev) => {
        const [hr, hc] = prev[0];
        const [dr, dc] = dirRef.current;
        const nr = hr + dr;
        const nc = hc + dc;
        if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE || prev.some(([r, c]) => r === nr && c === nc)) {
          setGameOver(true);
          setRunning(false);
          const won = score >= 5;
          if (won) playWinSfx();
          onComplete({ won, summary: `Snake scored ${score} orbs.` });
          return prev;
        }
        const ate = nr === food[0] && nc === food[1];
        const nextSnake: [number, number][] = [[nr, nc], ...prev];
        if (!ate) nextSnake.pop();
        else {
          playMoveSfx();
          setScore((s) => s + 1);
          setFood(spawnFood(nextSnake));
        }
        return nextSnake;
      });
    }, 150);
    return () => clearInterval(timer);
  }, [running, gameOver, food, score]);

  const reset = () => {
    setSnake([[7, 7], [7, 6], [7, 5]]);
    setFood([4, 9]);
    dirRef.current = [0, 1];
    setScore(0);
    setGameOver(false);
    setRunning(true);
  };

  return (
    <div className="space-y-4 max-w-sm mx-auto text-center">
      <div className="flex items-center justify-between text-xs font-mono-num">
        <span className="text-[#F3CF65] font-bold">Orbs: {score} (Goal: 5+)</span>
        <button type="button" onClick={reset} className="min-h-[36px] px-3 rounded-xl bg-white/5 text-[#D4AF37]">
          {running ? 'Restart' : 'Start / Reset'}
        </button>
      </div>

      <div className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-0.5 p-2 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/30 aspect-square">
        {Array.from({ length: SIZE * SIZE }, (_, idx) => {
          const r = Math.floor(idx / SIZE);
          const c = idx % SIZE;
          const isHead = snake[0][0] === r && snake[0][1] === c;
          const isBody = !isHead && snake.some(([sr, sc]) => sr === r && sc === c);
          const isFood = food[0] === r && food[1] === c;
          return (
            <div
              key={idx}
              className={`rounded-sm ${
                isHead
                  ? 'bg-[#F3CF65]'
                  : isBody
                  ? 'bg-[#7C3AED]'
                  : isFood
                  ? 'bg-emerald-400 rounded-full'
                  : 'bg-[#141021]'
              }`}
            />
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-2 max-w-[180px] mx-auto">
        <div />
        <button type="button" onClick={() => changeDir(-1, 0)} className="min-h-[44px] rounded-xl bg-[#1A132B] flex items-center justify-center text-[#F3CF65]">
          <ArrowUp className="w-5 h-5" />
        </button>
        <div />
        <button type="button" onClick={() => changeDir(0, -1)} className="min-h-[44px] rounded-xl bg-[#1A132B] flex items-center justify-center text-[#F3CF65]">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button type="button" onClick={() => changeDir(1, 0)} className="min-h-[44px] rounded-xl bg-[#1A132B] flex items-center justify-center text-[#F3CF65]">
          <ArrowDown className="w-5 h-5" />
        </button>
        <button type="button" onClick={() => changeDir(0, 1)} className="min-h-[44px] rounded-xl bg-[#1A132B] flex items-center justify-center text-[#F3CF65]">
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};

/* ============================================================================
   13. CROWN BRICK BREAKER
   ============================================================================ */
export const BrickBreakerGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paddleXRef = useRef(130);
  const [running, setRunning] = useState(true);
  const [score, setScore] = useState(0);
  const [status, setStatus] = useState('Auto-launched! Slide or drag across the arena to bounce.');

  useEffect(() => {
    if (!running) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 320;
    const H = 360;
    const paddleW = 72;
    let ballX = W / 2;
    let ballY = H - 45;
    let dx = 2.6;
    let dy = -3.0;
    let localScore = 0;

    const rows = 4;
    const cols = 6;
    const bricks: boolean[][] = Array.from({ length: rows }, () => Array(cols).fill(true));
    let raf = 0;

    const loop = () => {
      ctx.fillStyle = '#09080D';
      ctx.fillRect(0, 0, W, H);

      let remaining = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (!bricks[r][c]) continue;
          remaining++;
          const bx = 14 + c * 49;
          const by = 24 + r * 24;
          ctx.fillStyle = r % 2 === 0 ? '#D4AF37' : '#7C3AED';
          ctx.fillRect(bx, by, 44, 16);

          if (ballX > bx && ballX < bx + 44 && ballY > by && ballY < by + 16) {
            dy = -dy;
            bricks[r][c] = false;
            localScore += 10;
            setScore(localScore);
            playMoveSfx();
          }
        }
      }

      if (remaining === 0) {
        setRunning(false);
        playWinSfx();
        setStatus('All bricks shattered! Victory!');
        onComplete({ won: true, summary: `Brick Breaker cleared (${localScore} pts)!` });
        return;
      }

      ballX += dx;
      ballY += dy;
      if (ballX < 7 || ballX > W - 7) dx = -dx;
      if (ballY < 7) dy = -dy;

      const px = paddleXRef.current;
      if (ballY >= H - 28 && ballY <= H - 16 && ballX >= px && ballX <= px + paddleW && dy > 0) {
        dy = -Math.abs(dy);
        dx = ((ballX - (px + paddleW / 2)) / (paddleW / 2)) * 3.4;
        playToneSfx(440, 0.05);
      }

      if (ballY > H + 10) {
        setRunning(false);
        const won = localScore >= 100;
        if (won) playWinSfx();
        setStatus(`Ball missed · Final score ${localScore} (100+ wins).`);
        onComplete({ won, summary: `Brick Breaker scored ${localScore}.` });
        return;
      }

      // Draw paddle & ball
      ctx.fillStyle = '#F3CF65';
      ctx.fillRect(px, H - 22, paddleW, 10);

      ctx.beginPath();
      ctx.arc(ballX, ballY, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  const movePaddle = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 320;
    paddleXRef.current = Math.max(0, Math.min(320 - 72, x - 36));
  };

  return (
    <div className="space-y-3 max-w-sm mx-auto text-center">
      <div className="flex items-center justify-between text-xs font-mono-num">
        <span className="text-[#F3CF65] font-bold">Score: {score}</span>
        <button
          type="button"
          onClick={() => {
            setScore(0);
            setStatus('Break 10+ bricks (100 pts) to win!');
            setRunning(true);
          }}
          className="min-h-[38px] px-4 rounded-xl bg-[#D4AF37] text-[#09080D] font-bold"
        >
          {running ? 'Restart' : 'Launch Ball'}
        </button>
      </div>
      <p className="text-xs text-[#A89EC0]">{status}</p>
      <canvas
        ref={canvasRef}
        width={320}
        height={360}
        onMouseMove={(e) => movePaddle(e.clientX)}
        onTouchMove={(e) => {
          if (e.touches[0]) movePaddle(e.touches[0].clientX);
        }}
        className="w-full max-w-[320px] mx-auto rounded-2xl border border-[#D4AF37]/30 bg-[#09080D] touch-none"
      />
    </div>
  );
};

/* ============================================================================
   14. FLAPPY CROWN
   ============================================================================ */
export const FlappyCrownGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const velRef = useRef(0);
  const [running, setRunning] = useState(true);
  const [score, setScore] = useState(0);
  const [status, setStatus] = useState('Auto-started! Tap Flap or canvas to fly through 8+ obsidian gates.');

  const flap = () => {
    if (!running) {
      setScore(0);
      setStatus('Soaring! Pass 8 gates to win!');
      setRunning(true);
    }
    velRef.current = -5.4;
    playToneSfx(520, 0.05);
  };

  useEffect(() => {
    if (!running) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 320;
    const H = 340;
    let y = H / 2;
    velRef.current = -4;
    let pipes = [
      { x: 240, gapY: 140, passed: false },
      { x: 400, gapY: 180, passed: false },
    ];
    let localScore = 0;
    let raf = 0;

    const loop = () => {
      velRef.current += 0.28;
      y += velRef.current;

      ctx.fillStyle = '#09080D';
      ctx.fillRect(0, 0, W, H);

      for (const p of pipes) {
        p.x -= 2.1;
        if (p.x < -44) {
          p.x = 340;
          p.gapY = 85 + Math.random() * 165;
          p.passed = false;
        }

        ctx.fillStyle = '#5B21B6';
        ctx.fillRect(p.x, 0, 40, p.gapY - 56);
        ctx.fillRect(p.x, p.gapY + 56, 40, H - (p.gapY + 56));

        if (!p.passed && p.x + 40 < 76) {
          p.passed = true;
          localScore++;
          setScore(localScore);
          playMoveSfx();
        }

        if (76 + 10 > p.x && 76 - 10 < p.x + 40 && (y - 10 < p.gapY - 56 || y + 10 > p.gapY + 56)) {
          setRunning(false);
          const won = localScore >= 8;
          if (won) playWinSfx();
          setStatus(`Crashed! Passed ${localScore} gates (8+ wins).`);
          onComplete({ won, summary: `Flappy Crown passed ${localScore} gates.` });
          return;
        }
      }

      if (y < 10 || y > H - 10) {
        setRunning(false);
        const won = localScore >= 8;
        if (won) playWinSfx();
        setStatus(`Out of bounds! Passed ${localScore} gates.`);
        onComplete({ won, summary: `Flappy Crown passed ${localScore} gates.` });
        return;
      }

      ctx.beginPath();
      ctx.arc(76, y, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#F3CF65';
      ctx.fill();

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  return (
    <div className="space-y-3 max-w-sm mx-auto text-center">
      <div className="flex items-center justify-between text-xs font-mono-num">
        <span className="text-[#F3CF65] font-bold">Gates: {score} / 8</span>
        <span className="text-[#A89EC0]">{status}</span>
      </div>
      <canvas
        ref={canvasRef}
        width={320}
        height={340}
        onClick={flap}
        className="w-full max-w-[320px] mx-auto rounded-2xl border border-[#7C3AED]/40 bg-[#09080D] cursor-pointer"
      />
      <button
        type="button"
        onClick={flap}
        className="w-full max-w-[320px] min-h-[48px] rounded-xl bg-[#D4AF37] text-[#09080D] font-bold text-sm"
      >
        {running ? 'Flap Wings' : 'Start Flying'}
      </button>
    </div>
  );
};

/* ============================================================================
   15. STAR DEFENDER (SPACE INVADERS)
   ============================================================================ */
export const SpaceDefenderGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shipXRef = useRef(150);
  const bulletsRef = useRef<{ x: number; y: number }[]>([]);
  const [running, setRunning] = useState(true);
  const [score, setScore] = useState(0);
  const [status, setStatus] = useState('Wave deployed! Clear the alien fleet using Left/Right/Fire.');

  const fire = () => {
    if (!running) return;
    if (bulletsRef.current.length < 4) {
      bulletsRef.current.push({ x: shipXRef.current, y: 300 });
      playToneSfx(680, 0.05);
    }
  };

  useEffect(() => {
    if (!running) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const aliens: { x: number; y: number; alive: boolean }[] = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 6; c++) {
        aliens.push({ x: 35 + c * 42, y: 35 + r * 30, alive: true });
      }
    }
    let dir = 1.1;
    let localScore = 0;
    let raf = 0;

    const loop = () => {
      ctx.fillStyle = '#09080D';
      ctx.fillRect(0, 0, 320, 340);

      let edgeHit = false;
      let aliveCount = 0;
      for (const a of aliens) {
        if (!a.alive) continue;
        aliveCount++;
        a.x += dir;
        if (a.x > 295 || a.x < 15) edgeHit = true;
      }
      if (edgeHit) {
        dir = -dir;
        aliens.forEach((a) => {
          a.y += 14;
        });
      }

      bulletsRef.current = bulletsRef.current.filter((b) => {
        b.y -= 5.2;
        if (b.y < 0) return false;
        for (const a of aliens) {
          if (a.alive && Math.abs(b.x - a.x) < 14 && Math.abs(b.y - a.y) < 12) {
            a.alive = false;
            localScore += 10;
            setScore(localScore);
            playMoveSfx();
            return false;
          }
        }
        return true;
      });

      let breached = false;
      for (const a of aliens) {
        if (!a.alive) continue;
        if (a.y > 285) breached = true;
        ctx.fillStyle = '#9333EA';
        ctx.fillRect(a.x - 10, a.y - 8, 20, 14);
      }

      if (aliveCount === 0) {
        setRunning(false);
        playWinSfx();
        setStatus('Wave eliminated! Sector secured!');
        onComplete({ won: true, summary: 'Cleared Star Defender wave!' });
        return;
      }
      if (breached) {
        setRunning(false);
        setStatus('Invaders breached your defense line.');
        onComplete({ won: false, summary: `Star Defender scored ${localScore}.` });
        return;
      }

      ctx.fillStyle = '#F3CF65';
      for (const b of bulletsRef.current) {
        ctx.fillRect(b.x - 2, b.y - 6, 4, 10);
      }

      // Draw cannon
      ctx.fillStyle = '#D4AF37';
      ctx.fillRect(shipXRef.current - 16, 308, 32, 12);
      ctx.fillRect(shipXRef.current - 4, 298, 8, 10);

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  return (
    <div className="space-y-3 max-w-sm mx-auto text-center">
      <div className="flex items-center justify-between text-xs font-mono-num">
        <span className="text-[#F3CF65] font-bold">Score: {score}</span>
        <button
          type="button"
          onClick={() => {
            bulletsRef.current = [];
            shipXRef.current = 160;
            setScore(0);
            setStatus('Destroy all 18 invaders!');
            setRunning(true);
          }}
          className="min-h-[38px] px-4 rounded-xl bg-[#D4AF37] text-[#09080D] font-bold"
        >
          {running ? 'Restart' : 'Deploy Ship'}
        </button>
      </div>
      <p className="text-xs text-[#A89EC0]">{status}</p>
      <canvas ref={canvasRef} width={320} height={340} className="w-full max-w-[320px] mx-auto rounded-2xl border border-[#7C3AED]/40 bg-[#09080D]" />
      <div className="grid grid-cols-3 gap-2 max-w-[320px] mx-auto">
        <button
          type="button"
          onClick={() => { shipXRef.current = Math.max(20, shipXRef.current - 22); }}
          className="min-h-[44px] rounded-xl bg-[#1A132B] text-white font-bold"
        >
          ◀ Left
        </button>
        <button
          type="button"
          onClick={fire}
          className="min-h-[44px] rounded-xl bg-[#D4AF37] text-[#09080D] font-bold"
        >
          Fire
        </button>
        <button
          type="button"
          onClick={() => { shipXRef.current = Math.min(300, shipXRef.current + 22); }}
          className="min-h-[44px] rounded-xl bg-[#1A132B] text-white font-bold"
        >
          Right ▶
        </button>
      </div>
    </div>
  );
};

/* ============================================================================
   16. WHACK-A-GOBLIN
   ============================================================================ */
export const WhackGoblinGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [active, setActive] = useState<{ idx: number; kind: 'goblin' | 'crown' | 'bomb' } | null>(null);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(25);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    if (!running) return;
    const spawn = window.setInterval(() => {
      const idx = Math.floor(Math.random() * 9);
      const roll = Math.random();
      const kind = roll < 0.18 ? 'bomb' : roll < 0.4 ? 'crown' : 'goblin';
      setActive({ idx, kind });
    }, 650);
    const tick = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          setRunning(false);
          setActive(null);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => {
      clearInterval(spawn);
      clearInterval(tick);
    };
  }, [running]);

  useEffect(() => {
    if (!running && timeLeft === 0) {
      const won = score >= 120;
      if (won) playWinSfx();
      onComplete({ won, summary: `Whack-a-Goblin scored ${score} points.` });
    }
  }, [running, timeLeft]);

  const hit = (idx: number) => {
    if (!running || active?.idx !== idx) return;
    if (active.kind === 'bomb') {
      playToneSfx(160, 0.15);
      setScore((s) => Math.max(0, s - 25));
    } else if (active.kind === 'crown') {
      playWinSfx();
      setScore((s) => s + 25);
    } else {
      playMoveSfx();
      setScore((s) => s + 15);
    }
    setActive(null);
  };

  return (
    <div className="space-y-4 max-w-xs mx-auto text-center">
      <div className="flex items-center justify-between text-xs font-mono-num">
        <span className="text-[#F3CF65] font-bold">Score: {score} (120+ wins)</span>
        <span className="text-[#C4B5FD]">{timeLeft}s</span>
      </div>
      <div className="grid grid-cols-3 gap-2.5 p-3 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/25">
        {Array.from({ length: 9 }, (_, i) => {
          const item = active?.idx === i ? active.kind : null;
          return (
            <button
              key={i}
              type="button"
              onClick={() => hit(i)}
              className={`aspect-square min-h-[72px] rounded-2xl border text-2xl flex items-center justify-center transition-colors ${
                item === 'crown'
                  ? 'bg-[#D4AF37]/25 border-[#F3CF65]'
                  : item === 'bomb'
                  ? 'bg-rose-950/60 border-rose-500'
                  : item === 'goblin'
                  ? 'bg-[#291D47] border-[#9333EA]'
                  : 'bg-[#141021] border-white/10'
              }`}
            >
              {item === 'goblin' ? '👺' : item === 'crown' ? '👑' : item === 'bomb' ? '💣' : ''}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => {
          setScore(0);
          setTimeLeft(25);
          setRunning(true);
        }}
        className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-[#09080D] font-bold text-sm"
      >
        {running ? 'Running...' : 'Start 25s Rush'}
      </button>
    </div>
  );
};

/* ============================================================================
   17. IMPERIAL REFLEX (REACTION SPEED DUEL)
   ============================================================================ */
export const ReactionDuelGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [phase, setPhase] = useState<'idle' | 'wait' | 'go' | 'done'>('idle');
  const [times, setTimes] = useState<number[]>([]);
  const goAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const [msg, setMsg] = useState('Complete 5 reflex taps under 340ms average to win.');

  const startRound = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setPhase('wait');
    setMsg('Wait for GOLD...');
    const delay = 1100 + Math.random() * 1900;
    timerRef.current = window.setTimeout(() => {
      goAtRef.current = performance.now();
      setPhase('go');
      setMsg('TAP NOW!');
    }, delay);
  };

  useEffect(() => {
    startRound();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handlePadClick = () => {
    if (phase === 'idle' || phase === 'done') {
      setTimes([]);
      startRound();
      return;
    }
    if (phase === 'wait') {
      if (timerRef.current) clearTimeout(timerRef.current);
      setMsg('Too early! Click to retry round.');
      setPhase('idle');
      return;
    }
    if (phase === 'go') {
      const ms = Math.round(performance.now() - goAtRef.current);
      playMoveSfx();
      const next = [...times, ms];
      setTimes(next);
      if (next.length >= 5) {
        const avg = Math.round(next.reduce((a, b) => a + b, 0) / next.length);
        const won = avg <= 340;
        if (won) playWinSfx();
        setPhase('done');
        setMsg(`5-round average: ${avg}ms ${won ? '— Victory!' : '(Need ≤ 340ms)'}`);
        onComplete({ won, summary: `Imperial Reflex avg ${avg}ms.` });
      } else {
        setMsg(`${ms}ms! Next round starting...`);
        startRound();
      }
    }
  };

  return (
    <div className="space-y-4 max-w-md mx-auto text-center">
      <div className="text-sm font-semibold text-white">{msg}</div>
      <button
        type="button"
        onClick={handlePadClick}
        className={`w-full h-48 rounded-2xl border-2 font-display text-xl font-bold transition-colors ${
          phase === 'go'
            ? 'bg-[#D4AF37] border-[#F3CF65] text-[#09080D]'
            : phase === 'wait'
            ? 'bg-[#281442] border-[#9333EA] text-white'
            : 'bg-[#120E1D] border-[#D4AF37]/30 text-[#F3CF65]'
        }`}
      >
        {phase === 'go' ? 'TAP!' : phase === 'wait' ? 'HOLD...' : `Start Reflex Test (${times.length}/5)`}
      </button>
      {times.length > 0 && (
        <div className="flex justify-center gap-2 text-xs font-mono-num text-[#C4B5FD]">
          {times.map((t, i) => (
            <span key={i}>{t}ms</span>
          ))}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   18. 2048 IMPERIAL
   ============================================================================ */
function spawnTile(grid: number[]): number[] {
  const empty = grid.map((v, i) => (v === 0 ? i : -1)).filter((i) => i !== -1);
  if (empty.length === 0) return grid;
  const next = [...grid];
  next[empty[Math.floor(Math.random() * empty.length)]] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function slideLine(line: number[]): { result: number[]; gained: number } {
  const nonZero = line.filter((x) => x !== 0);
  const merged: number[] = [];
  let gained = 0;
  for (let i = 0; i < nonZero.length; i++) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      merged.push(val);
      gained += val;
      i++;
    } else {
      merged.push(nonZero[i]);
    }
  }
  while (merged.length < 4) merged.push(0);
  return { result: merged, gained };
}

export const Game2048: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [grid, setGrid] = useState<number[]>(() => spawnTile(spawnTile(Array(16).fill(0))));
  const [score, setScore] = useState(0);
  const [claimedWin, setClaimedWin] = useState(false);

  const move = (dir: 'up' | 'down' | 'left' | 'right') => {
    const next = [...grid];
    let totalGain = 0;
    let changed = false;

    for (let i = 0; i < 4; i++) {
      const indices =
        dir === 'left'
          ? [i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 3]
          : dir === 'right'
          ? [i * 4 + 3, i * 4 + 2, i * 4 + 1, i * 4]
          : dir === 'up'
          ? [i, i + 4, i + 8, i + 12]
          : [i + 12, i + 8, i + 4, i];
      const line = indices.map((idx) => grid[idx]);
      const { result, gained } = slideLine(line);
      totalGain += gained;
      indices.forEach((idx, k) => {
        if (next[idx] !== result[k]) changed = true;
        next[idx] = result[k];
      });
    }

    if (!changed) return;
    playMoveSfx();
    const withSpawn = spawnTile(next);
    const nextScore = score + totalGain;
    setGrid(withSpawn);
    setScore(nextScore);

    if (!claimedWin && withSpawn.some((v) => v >= 256)) {
      setClaimedWin(true);
      playWinSfx();
      onComplete({ won: true, summary: `2048 Imperial reached 256+ tile (${nextScore} pts)!` });
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') { e.preventDefault(); move('up'); }
      if (e.key === 'ArrowDown') { e.preventDefault(); move('down'); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); move('left'); }
      if (e.key === 'ArrowRight') { e.preventDefault(); move('right'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const reset = () => {
    setGrid(spawnTile(spawnTile(Array(16).fill(0))));
    setScore(0);
    setClaimedWin(false);
  };

  return (
    <div className="space-y-4 max-w-xs mx-auto text-center">
      <div className="flex items-center justify-between text-xs font-mono-num">
        <span className="text-[#F3CF65] font-bold">Score: {score} (Reach 256 to win!)</span>
        <button type="button" onClick={reset} className="min-h-[36px] px-3 rounded-xl bg-white/5 text-[#D4AF37] inline-flex items-center gap-1">
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2 p-2.5 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/30">
        {grid.map((val, i) => (
          <div
            key={i}
            className={`aspect-square rounded-xl flex items-center justify-center font-mono-num font-bold text-base ${
              val === 0
                ? 'bg-[#151123] text-transparent'
                : val >= 128
                ? 'bg-[#D4AF37] text-[#09080D]'
                : val >= 16
                ? 'bg-[#7C3AED] text-white'
                : 'bg-[#231B38] text-[#F3CF65]'
            }`}
          >
            {val || '.'}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 max-w-[180px] mx-auto">
        <div />
        <button type="button" onClick={() => move('up')} className="min-h-[44px] rounded-xl bg-[#1A132B] flex items-center justify-center text-[#F3CF65]">
          <ArrowUp className="w-5 h-5" />
        </button>
        <div />
        <button type="button" onClick={() => move('left')} className="min-h-[44px] rounded-xl bg-[#1A132B] flex items-center justify-center text-[#F3CF65]">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button type="button" onClick={() => move('down')} className="min-h-[44px] rounded-xl bg-[#1A132B] flex items-center justify-center text-[#F3CF65]">
          <ArrowDown className="w-5 h-5" />
        </button>
        <button type="button" onClick={() => move('right')} className="min-h-[44px] rounded-xl bg-[#1A132B] flex items-center justify-center text-[#F3CF65]">
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
