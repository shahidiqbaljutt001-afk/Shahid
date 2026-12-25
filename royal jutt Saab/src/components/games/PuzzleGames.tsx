import React, { useEffect, useState } from 'react';
import { Flag, RotateCcw } from 'lucide-react';
import { playMoveSfx, playToneSfx, playWinSfx } from '../../services/sfx';
import type { SoloGameProps } from './gameShared';

/* ============================================================================
   19. OBSIDIAN MINESWEEPER (8x8, 10 mines)
   ============================================================================ */
interface MineCell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adj: number;
}

function createMineBoard(): MineCell[] {
  const cells: MineCell[] = Array.from({ length: 64 }, () => ({
    mine: false,
    revealed: false,
    flagged: false,
    adj: 0,
  }));
  let placed = 0;
  while (placed < 10) {
    const idx = Math.floor(Math.random() * 64);
    if (!cells[idx].mine) {
      cells[idx].mine = true;
      placed++;
    }
  }
  for (let i = 0; i < 64; i++) {
    if (cells[i].mine) continue;
    const r = Math.floor(i / 8);
    const c = i % 8;
    let count = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && cells[nr * 8 + nc].mine) count++;
      }
    }
    cells[i].adj = count;
  }
  return cells;
}

export const MinesweeperGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [board, setBoard] = useState<MineCell[]>(createMineBoard);
  const [flagMode, setFlagMode] = useState(false);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  const reveal = (idx: number) => {
    if (status !== 'playing') return;
    const next = board.map((c) => ({ ...c }));
    if (flagMode) {
      if (!next[idx].revealed) next[idx].flagged = !next[idx].flagged;
      setBoard(next);
      return;
    }
    if (next[idx].flagged || next[idx].revealed) return;
    if (next[idx].mine) {
      next.forEach((c) => { if (c.mine) c.revealed = true; });
      setBoard(next);
      setStatus('lost');
      playToneSfx(140, 0.25);
      onComplete({ won: false, summary: 'Hit a mine in Obsidian Minesweeper.' });
      return;
    }

    const queue = [idx];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (next[cur].revealed || next[cur].mine) continue;
      next[cur].revealed = true;
      if (next[cur].adj === 0) {
        const r = Math.floor(cur / 8);
        const c = cur % 8;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) queue.push(nr * 8 + nc);
          }
        }
      }
    }

    playMoveSfx();
    setBoard(next);
    if (next.every((c) => c.mine || c.revealed)) {
      setStatus('won');
      playWinSfx();
      onComplete({ won: true, summary: 'Cleared Obsidian Minesweeper!' });
    }
  };

  return (
    <div className="space-y-3 max-w-sm mx-auto">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setFlagMode((v) => !v)}
          className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 ${
            flagMode ? 'bg-[#D4AF37] border-[#F3CF65] text-[#09080D]' : 'bg-[#161224] border-white/10 text-[#C4B5FD]'
          }`}
        >
          <Flag className="w-3.5 h-3.5" /> {flagMode ? 'Flag Mode ON' : 'Dig Mode'}
        </button>
        <span className="text-xs font-semibold text-[#F3CF65]">
          {status === 'won' ? 'Cleared!' : status === 'lost' ? 'Boom!' : '10 Mines'}
        </span>
        <button
          type="button"
          onClick={() => { setBoard(createMineBoard()); setStatus('playing'); }}
          className="min-h-[40px] px-3 rounded-xl bg-white/5 text-xs text-[#D4AF37] inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </button>
      </div>

      <div className="grid grid-cols-8 gap-1 p-2 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/30">
        {board.map((cell, i) => (
          <button
            key={i}
            type="button"
            onClick={() => reveal(i)}
            className={`aspect-square rounded-md text-xs font-mono-num font-bold flex items-center justify-center border ${
              cell.revealed
                ? cell.mine
                  ? 'bg-rose-600 border-rose-400 text-white'
                  : 'bg-[#1B152C] border-white/5 text-[#F3CF65]'
                : 'bg-[#120E1D] border-[#7C3AED]/30 hover:border-[#D4AF37]'
            }`}
          >
            {cell.revealed ? (cell.mine ? '💣' : cell.adj || '') : cell.flagged ? '🚩' : ''}
          </button>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
   20. 15-TILE ROYAL SLIDE
   ============================================================================ */
function createSolvable15(): number[] {
  const arr = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0];
  let empty = 15;
  for (let i = 0; i < 140; i++) {
    const r = Math.floor(empty / 4);
    const c = empty % 4;
    const neighbors: number[] = [];
    if (r > 0) neighbors.push(empty - 4);
    if (r < 3) neighbors.push(empty + 4);
    if (c > 0) neighbors.push(empty - 1);
    if (c < 3) neighbors.push(empty + 1);
    const pick = neighbors[Math.floor(Math.random() * neighbors.length)];
    [arr[empty], arr[pick]] = [arr[pick], arr[empty]];
    empty = pick;
  }
  return arr;
}

export const Puzzle15Game: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [tiles, setTiles] = useState<number[]>(createSolvable15);
  const [moves, setMoves] = useState(0);
  const [won, setWon] = useState(false);

  const clickTile = (idx: number) => {
    if (won) return;
    const empty = tiles.indexOf(0);
    const r1 = Math.floor(idx / 4);
    const c1 = idx % 4;
    const r2 = Math.floor(empty / 4);
    const c2 = empty % 4;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;

    playMoveSfx();
    const next = [...tiles];
    [next[idx], next[empty]] = [next[empty], next[idx]];
    setTiles(next);
    setMoves((m) => m + 1);

    const solved = next.slice(0, 15).every((v, i) => v === i + 1);
    if (solved) {
      setWon(true);
      playWinSfx();
      onComplete({ won: true, summary: `Solved 15-Tile Slide in ${moves + 1} moves!` });
    }
  };

  return (
    <div className="space-y-4 max-w-xs mx-auto text-center">
      <div className="flex items-center justify-between text-xs font-mono-num">
        <span className="text-[#F3CF65] font-bold">{won ? 'Solved!' : `Moves: ${moves}`}</span>
        <button
          type="button"
          onClick={() => { setTiles(createSolvable15()); setMoves(0); setWon(false); }}
          className="min-h-[38px] px-3 rounded-xl bg-white/5 text-[#D4AF37]"
        >
          Shuffle
        </button>
      </div>
      <div className="grid grid-cols-4 gap-2 p-3 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/30">
        {tiles.map((val, i) => (
          <button
            key={i}
            type="button"
            disabled={val === 0}
            onClick={() => clickTile(i)}
            className={`aspect-square min-h-[54px] rounded-xl font-mono-num text-lg font-bold flex items-center justify-center transition-colors ${
              val === 0
                ? 'bg-transparent cursor-default'
                : 'bg-[#1D1533] hover:bg-[#7C3AED] border border-[#D4AF37]/40 text-[#F3CF65]'
            }`}
          >
            {val || ''}
          </button>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
   21. VELVET MEMORY PAIRS (4x4)
   ============================================================================ */
const MEMORY_ICONS = ['👑', '💎', '🦅', '🌹', '🎲', '🎵', '⚡', '🏆'];

function createMemoryDeck() {
  return [...MEMORY_ICONS, ...MEMORY_ICONS]
    .sort(() => Math.random() - 0.5)
    .map((icon, idx) => ({ id: idx, icon, matched: false }));
}

export const MemoryMatchGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [cards, setCards] = useState(createMemoryDeck);
  const [flipped, setFlipped] = useState<number[]>([]);
  const [turns, setTurns] = useState(0);
  const [won, setWon] = useState(false);

  const flip = (idx: number) => {
    if (won || flipped.length >= 2 || flipped.includes(idx) || cards[idx].matched) return;
    playMoveSfx();
    const nextFlipped = [...flipped, idx];
    setFlipped(nextFlipped);

    if (nextFlipped.length === 2) {
      setTurns((t) => t + 1);
      const [a, b] = nextFlipped;
      if (cards[a].icon === cards[b].icon) {
        const nextCards = cards.map((c, i) => (i === a || i === b ? { ...c, matched: true } : c));
        setCards(nextCards);
        setFlipped([]);
        if (nextCards.every((c) => c.matched)) {
          setWon(true);
          playWinSfx();
          onComplete({ won: true, summary: `Matched all Memory Pairs in ${turns + 1} turns!` });
        }
      } else {
        setTimeout(() => setFlipped([]), 650);
      }
    }
  };

  return (
    <div className="space-y-4 max-w-xs mx-auto text-center">
      <div className="flex items-center justify-between text-xs font-mono-num">
        <span className="text-[#F3CF65] font-bold">{won ? 'All Matched!' : `Turns: ${turns}`}</span>
        <button
          type="button"
          onClick={() => { setCards(createMemoryDeck()); setFlipped([]); setTurns(0); setWon(false); }}
          className="min-h-[38px] px-3 rounded-xl bg-white/5 text-[#D4AF37]"
        >
          Reset
        </button>
      </div>
      <div className="grid grid-cols-4 gap-2 p-3 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/30">
        {cards.map((card, i) => {
          const open = card.matched || flipped.includes(i);
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => flip(i)}
              className={`aspect-square min-h-[54px] rounded-xl text-2xl flex items-center justify-center border transition-all ${
                card.matched
                  ? 'bg-[#D4AF37]/20 border-[#D4AF37]'
                  : open
                  ? 'bg-[#281C47] border-[#9333EA]'
                  : 'bg-[#141021] border-white/10 hover:border-[#D4AF37]/50'
              }`}
            >
              {open ? card.icon : '✦'}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
   22. PALACE LIGHTS OUT (5x5)
   ============================================================================ */
function createSolvableLights(): boolean[] {
  const g = Array(25).fill(false);
  const toggleAt = (arr: boolean[], idx: number) => {
    const r = Math.floor(idx / 5);
    const c = idx % 5;
    [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dr, dc]) => {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < 5 && nc >= 0 && nc < 5) arr[nr * 5 + nc] = !arr[nr * 5 + nc];
    });
  };
  for (let i = 0; i < 6; i++) toggleAt(g, Math.floor(Math.random() * 25));
  if (g.every((v) => !v)) toggleAt(g, 12);
  return g;
}

export const LightsOutGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [grid, setGrid] = useState<boolean[]>(createSolvableLights);
  const [won, setWon] = useState(false);

  const toggle = (idx: number) => {
    if (won) return;
    playMoveSfx();
    const next = [...grid];
    const r = Math.floor(idx / 5);
    const c = idx % 5;
    [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dr, dc]) => {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < 5 && nc >= 0 && nc < 5) next[nr * 5 + nc] = !next[nr * 5 + nc];
    });
    setGrid(next);
    if (next.every((v) => !v)) {
      setWon(true);
      playWinSfx();
      onComplete({ won: true, summary: 'Turned off all Palace Lights!' });
    }
  };

  return (
    <div className="space-y-4 max-w-xs mx-auto text-center">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#F3CF65] font-bold">{won ? 'All Lights Off!' : 'Turn every lantern dark'}</span>
        <button
          type="button"
          onClick={() => { setGrid(createSolvableLights()); setWon(false); }}
          className="min-h-[38px] px-3 rounded-xl bg-white/5 text-[#D4AF37]"
        >
          New Board
        </button>
      </div>
      <div className="grid grid-cols-5 gap-2 p-3 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/30">
        {grid.map((lit, i) => (
          <button
            key={i}
            type="button"
            onClick={() => toggle(i)}
            className={`aspect-square min-h-[48px] rounded-xl border transition-all ${
              lit ? 'bg-[#F3CF65] border-white shadow-[0_0_15px_rgba(243,207,101,0.45)]' : 'bg-[#161224] border-white/10'
            }`}
          />
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
   23. GEM CODE BREAKER (MASTERMIND)
   ============================================================================ */
const GEMS = ['🟡', '🟣', '🔵', '🟢', '🔴', '⚪'];

function randomCode(): number[] {
  return Array.from({ length: 4 }, () => Math.floor(Math.random() * GEMS.length));
}

export const MastermindGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [secret, setSecret] = useState<number[]>(randomCode);
  const [guess, setGuess] = useState<number[]>([0, 1, 2, 3]);
  const [history, setHistory] = useState<{ guess: number[]; exact: number; color: number }[]>([]);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  const submitGuess = () => {
    if (status !== 'playing') return;
    playMoveSfx();
    let exact = 0;
    const sRem: number[] = [];
    const gRem: number[] = [];
    for (let i = 0; i < 4; i++) {
      if (guess[i] === secret[i]) exact++;
      else {
        sRem.push(secret[i]);
        gRem.push(guess[i]);
      }
    }
    let color = 0;
    for (const g of gRem) {
      const idx = sRem.indexOf(g);
      if (idx !== -1) {
        color++;
        sRem.splice(idx, 1);
      }
    }
    const nextHist = [...history, { guess: [...guess], exact, color }];
    setHistory(nextHist);
    if (exact === 4) {
      setStatus('won');
      playWinSfx();
      onComplete({ won: true, summary: `Cracked Gem Code in ${nextHist.length} tries!` });
    } else if (nextHist.length >= 8) {
      setStatus('lost');
      onComplete({ won: false, summary: 'Gem Code Breaker out of attempts.' });
    }
  };

  return (
    <div className="space-y-4 max-w-sm mx-auto">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#F3CF65] font-bold">
          {status === 'won'
            ? 'Code Cracked!'
            : status === 'lost'
            ? `Code was ${secret.map((i) => GEMS[i]).join(' ')}`
            : `Attempt ${history.length + 1}/8`}
        </span>
        <button
          type="button"
          onClick={() => { setSecret(randomCode()); setHistory([]); setStatus('playing'); }}
          className="min-h-[36px] px-3 rounded-xl bg-white/5 text-[#D4AF37]"
        >
          Reset
        </button>
      </div>

      <div className="space-y-1.5 max-h-48 overflow-y-auto p-3 rounded-2xl bg-[#0D0A16] border border-white/10">
        {history.length === 0 && <p className="text-xs text-[#685F80] text-center">Cycle gems below and tap Check.</p>}
        {history.map((row, idx) => (
          <div key={idx} className="flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-[#151123]">
            <span>{row.guess.map((g) => GEMS[g]).join(' ')}</span>
            <span className="font-mono-num text-[#F3CF65]">{row.exact} Exact · {row.color} Color</span>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-center gap-2">
        {guess.map((g, i) => (
          <button
            key={i}
            type="button"
            disabled={status !== 'playing'}
            onClick={() => setGuess((prev) => prev.map((v, idx) => (idx === i ? (v + 1) % GEMS.length : v)))}
            className="w-12 h-12 rounded-xl bg-[#1A132B] border border-[#D4AF37]/40 text-xl"
          >
            {GEMS[g]}
          </button>
        ))}
        <button
          type="button"
          disabled={status !== 'playing'}
          onClick={submitGuess}
          className="min-h-[48px] px-4 rounded-xl bg-[#D4AF37] text-[#09080D] font-bold text-xs"
        >
          Check
        </button>
      </div>
    </div>
  );
};

/* ============================================================================
   24. ROYAL ECHO SIMON
   ============================================================================ */
const SIMON_PADS = [
  { id: 0, color: 'bg-[#D4AF37]', freq: 392 },
  { id: 1, color: 'bg-[#7C3AED]', freq: 523.25 },
  { id: 2, color: 'bg-emerald-500', freq: 659.25 },
  { id: 3, color: 'bg-rose-500', freq: 783.99 },
];

export const SimonEchoGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [seq, setSeq] = useState<number[]>([]);
  const [userIdx, setUserIdx] = useState(0);
  const [lit, setLit] = useState<number | null>(null);
  const [playingSeq, setPlayingSeq] = useState(false);
  const [msg, setMsg] = useState('Reach Round 6 to claim the Royal Echo reward!');

  const playSequence = async (target: number[]) => {
    setPlayingSeq(true);
    for (const pad of target) {
      setLit(pad);
      playToneSfx(SIMON_PADS[pad].freq, 0.2);
      await new Promise((r) => setTimeout(r, 420));
      setLit(null);
      await new Promise((r) => setTimeout(r, 150));
    }
    setPlayingSeq(false);
  };

  const start = () => {
    const first = [Math.floor(Math.random() * 4)];
    setSeq(first);
    setUserIdx(0);
    setMsg('Round 1 — watch carefully');
    playSequence(first);
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      start();
    }, 300);
    return () => window.clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tap = (padId: number) => {
    if (playingSeq || seq.length === 0) return;
    playToneSfx(SIMON_PADS[padId].freq, 0.16);
    setLit(padId);
    setTimeout(() => setLit(null), 180);

    if (seq[userIdx] !== padId) {
      const won = seq.length >= 6;
      setMsg(`Missed on Round ${seq.length}! ${won ? 'Goal reached!' : 'Tap Start to retry.'}`);
      setSeq([]);
      onComplete({ won, summary: `Simon Echo reached Round ${seq.length}.` });
      return;
    }

    if (userIdx + 1 === seq.length) {
      if (seq.length === 6) {
        playWinSfx();
        setMsg('Cleared Round 6 — Royal Echo Master!');
        setSeq([]);
        onComplete({ won: true, summary: 'Cleared Round 6 in Royal Echo Simon!' });
        return;
      }
      const next = [...seq, Math.floor(Math.random() * 4)];
      setSeq(next);
      setUserIdx(0);
      setMsg(`Round ${next.length} — watch carefully`);
      setTimeout(() => playSequence(next), 500);
    } else {
      setUserIdx(userIdx + 1);
    }
  };

  return (
    <div className="space-y-4 max-w-xs mx-auto text-center">
      <div className="text-xs font-semibold text-[#F3CF65]">{msg}</div>
      <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/30">
        {SIMON_PADS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => tap(p.id)}
            className={`h-24 rounded-2xl transition-all ${p.color} ${
              lit === p.id ? 'opacity-100 scale-105 ring-4 ring-white' : 'opacity-65 hover:opacity-85'
            }`}
          />
        ))}
      </div>
      <button
        type="button"
        onClick={start}
        className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-[#09080D] font-bold text-sm"
      >
        {seq.length > 0 ? `Round ${seq.length} Active` : 'Start Simon Sequence'}
      </button>
    </div>
  );
};

/* ============================================================================
   25. CROWN MINI SUDOKU (4x4)
   ============================================================================ */
const SUDOKU_PRESETS = [
  {
    puzzle: [1, 0, 0, 4, 0, 4, 1, 0, 0, 1, 4, 0, 4, 0, 0, 1],
    solution: [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1],
  },
  {
    puzzle: [0, 2, 4, 0, 4, 0, 0, 2, 2, 0, 0, 1, 0, 1, 2, 0],
    solution: [1, 2, 4, 3, 4, 3, 1, 2, 2, 4, 3, 1, 3, 1, 2, 4],
  },
];

export const MiniSudokuGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [presetIdx, setPresetIdx] = useState(0);
  const preset = SUDOKU_PRESETS[presetIdx];
  const [cells, setCells] = useState<number[]>(() => [...preset.puzzle]);
  const [won, setWon] = useState(false);

  useEffect(() => {
    setCells([...SUDOKU_PRESETS[presetIdx].puzzle]);
    setWon(false);
  }, [presetIdx]);

  const cycleCell = (idx: number) => {
    if (won || preset.puzzle[idx] !== 0) return;
    playMoveSfx();
    const next = [...cells];
    next[idx] = (next[idx] % 4) + 1;
    setCells(next);

    if (next.every((v, i) => v === preset.solution[i])) {
      setWon(true);
      playWinSfx();
      onComplete({ won: true, summary: 'Solved Crown Mini Sudoku!' });
    }
  };

  return (
    <div className="space-y-4 max-w-xs mx-auto text-center">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#F3CF65] font-bold">{won ? 'Sudoku Solved!' : 'Tap empty tiles (1–4)'}</span>
        <button
          type="button"
          onClick={() => setPresetIdx((i) => (i + 1) % SUDOKU_PRESETS.length)}
          className="min-h-[38px] px-3 rounded-xl bg-white/5 text-[#D4AF37]"
        >
          New Puzzle
        </button>
      </div>
      <div className="grid grid-cols-4 gap-2 p-3 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/30">
        {cells.map((val, i) => {
          const locked = preset.puzzle[i] !== 0;
          return (
            <button
              key={i}
              type="button"
              disabled={locked}
              onClick={() => cycleCell(i)}
              className={`aspect-square min-h-[54px] rounded-xl font-mono-num text-lg font-bold border ${
                locked
                  ? 'bg-[#1D1533] border-[#7C3AED]/40 text-[#C4B5FD]'
                  : 'bg-[#120E1D] border-[#D4AF37]/40 text-[#F3CF65] hover:bg-[#231B38]'
              }`}
            >
              {val || ''}
            </button>
          );
        })}
      </div>
    </div>
  );
};
