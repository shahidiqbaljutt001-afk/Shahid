import React, { useEffect, useState } from 'react';
import { Crown, RotateCcw } from 'lucide-react';
import { playMoveSfx, playWinSfx } from '../../services/sfx';
import type { SoloGameProps } from './gameShared';

/* ============================================================================
   1. IMPERIAL CONNECT 4 (7x6)
   ============================================================================ */
export const ConnectFourGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const ROWS = 6;
  const COLS = 7;
  const [board, setBoard] = useState<(0 | 1 | null)[][]>(() =>
    Array.from({ length: ROWS }, () => Array(COLS).fill(null))
  );
  const [turn, setTurn] = useState<0 | 1>(0);
  const [winner, setWinner] = useState<0 | 1 | 'draw' | null>(null);
  const [winCells, setWinCells] = useState<string[]>([]);

  const findRow = (b: (0 | 1 | null)[][], col: number) => {
    for (let r = ROWS - 1; r >= 0; r--) {
      if (b[r][col] === null) return r;
    }
    return -1;
  };

  const checkWin = (b: (0 | 1 | null)[][]): { winner: 0 | 1 | 'draw' | null; cells: string[] } => {
    const dirs = [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, -1],
    ];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const p = b[r][c];
        if (p === null) continue;
        for (const [dr, dc] of dirs) {
          const line = [`${r}-${c}`];
          for (let k = 1; k < 4; k++) {
            const nr = r + dr * k;
            const nc = c + dc * k;
            if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || b[nr][nc] !== p) break;
            line.push(`${nr}-${nc}`);
          }
          if (line.length === 4) return { winner: p, cells: line };
        }
      }
    }
    if (b[0].every((v) => v !== null)) return { winner: 'draw', cells: [] };
    return { winner: null, cells: [] };
  };

  const dropCol = (col: number) => {
    if (winner !== null || turn !== 0) return;
    const row = findRow(board, col);
    if (row === -1) return;
    playMoveSfx();
    const next = board.map((r) => [...r]);
    next[row][col] = 0;
    const res = checkWin(next);
    setBoard(next);
    if (res.winner !== null) {
      setWinner(res.winner);
      setWinCells(res.cells);
      if (res.winner === 0) playWinSfx();
      onComplete({
        won: res.winner === 0,
        summary: res.winner === 0 ? 'Won Imperial Connect 4!' : 'Connect 4 match ended.',
      });
    } else {
      setTurn(1);
    }
  };

  useEffect(() => {
    if (turn !== 1 || winner !== null) return;
    const timer = window.setTimeout(() => {
      const validCols = Array.from({ length: COLS }, (_, c) => c).filter((c) => findRow(board, c) !== -1);
      if (validCols.length === 0) return;

      // Smart AI: 1. Win now, 2. Block player win, 3. Center preference
      let chosen = validCols[Math.floor(Math.random() * validCols.length)];
      for (const c of validCols) {
        const r = findRow(board, c);
        const test = board.map((row) => [...row]);
        test[r][c] = 1;
        if (checkWin(test).winner === 1) {
          chosen = c;
          break;
        }
      }
      if (chosen === validCols[0] || board[findRow(board, chosen)][chosen] === null) {
        let foundWin = false;
        for (const c of validCols) {
          const r = findRow(board, c);
          const test = board.map((row) => [...row]);
          test[r][c] = 1;
          if (checkWin(test).winner === 1) {
            chosen = c;
            foundWin = true;
            break;
          }
        }
        if (!foundWin) {
          let foundBlock = false;
          for (const c of validCols) {
            const r = findRow(board, c);
            const test = board.map((row) => [...row]);
            test[r][c] = 0;
            if (checkWin(test).winner === 0) {
              chosen = c;
              foundBlock = true;
              break;
            }
          }
          if (!foundBlock) {
            const centerOrder = [3, 2, 4, 1, 5, 0, 6];
            chosen = centerOrder.find((c) => validCols.includes(c)) ?? chosen;
          }
        }
      }

      const r = findRow(board, chosen);
      const next = board.map((row) => [...row]);
      next[r][chosen] = 1;
      playMoveSfx();
      const res = checkWin(next);
      setBoard(next);
      if (res.winner !== null) {
        setWinner(res.winner);
        setWinCells(res.cells);
        onComplete({
          won: false,
          summary: res.winner === 1 ? 'Royal AI won Connect 4.' : 'Connect 4 draw.',
        });
      } else {
        setTurn(0);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [turn, winner, board]);

  const reset = () => {
    setBoard(Array.from({ length: ROWS }, () => Array(COLS).fill(null)));
    setTurn(0);
    setWinner(null);
    setWinCells([]);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-sm font-semibold text-white">
          {winner === 0
            ? 'You win! Gold aligns four!'
            : winner === 1
            ? 'Royal AI wins this round.'
            : winner === 'draw'
            ? 'Board full — Draw!'
            : turn === 0
            ? 'Your turn (Gold Disc)'
            : 'Royal AI is thinking...'}
        </div>
        <button
          type="button"
          onClick={reset}
          className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#D4AF37] inline-flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </button>
      </div>

      <div className="max-w-md mx-auto p-3 rounded-2xl bg-[#110D1C] border border-[#D4AF37]/30">
        <div className="grid grid-cols-7 gap-1.5 mb-2">
          {Array.from({ length: COLS }, (_, c) => (
            <button
              key={c}
              type="button"
              disabled={winner !== null || turn !== 0 || findRow(board, c) === -1}
              onClick={() => dropCol(c)}
              className="min-h-[36px] rounded-lg bg-[#1F1733] hover:bg-[#D4AF37] hover:text-[#09080D] text-xs font-bold text-[#F3CF65] disabled:opacity-30 transition-colors"
            >
              ↓
            </button>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {board.map((row, rIdx) =>
            row.map((cell, cIdx) => {
              const isWin = winCells.includes(`${rIdx}-${cIdx}`);
              return (
                <button
                  key={`${rIdx}-${cIdx}`}
                  type="button"
                  onClick={() => dropCol(cIdx)}
                  className={`aspect-square rounded-full border transition-all ${
                    cell === 0
                      ? 'bg-[#D4AF37] border-[#F3CF65]'
                      : cell === 1
                      ? 'bg-[#7C3AED] border-[#C4B5FD]'
                      : 'bg-[#09080D] border-white/10'
                  } ${isWin ? 'ring-2 ring-white scale-105' : ''}`}
                  aria-label={`Row ${rIdx + 1} Column ${cIdx + 1}`}
                />
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   2. VELVET REVERSI / OTHELLO (8x8)
   ============================================================================ */
type OthelloDisc = 0 | 1 | null;

function createOthelloBoard(): OthelloDisc[][] {
  const b: OthelloDisc[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  b[3][3] = 1;
  b[3][4] = 0;
  b[4][3] = 0;
  b[4][4] = 1;
  return b;
}

function getFlips(b: OthelloDisc[][], r: number, c: number, player: 0 | 1): [number, number][] {
  if (b[r][c] !== null) return [];
  const opp: 0 | 1 = player === 0 ? 1 : 0;
  const dirs = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1],           [0, 1],
    [1, -1],  [1, 0],  [1, 1],
  ];
  const allFlips: [number, number][] = [];
  for (const [dr, dc] of dirs) {
    const line: [number, number][] = [];
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && b[nr][nc] === opp) {
      line.push([nr, nc]);
      nr += dr;
      nc += dc;
    }
    if (line.length > 0 && nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && b[nr][nc] === player) {
      allFlips.push(...line);
    }
  }
  return allFlips;
}

function getLegalMoves(b: OthelloDisc[][], player: 0 | 1): Array<{ r: number; c: number; flips: [number, number][] }> {
  const moves: Array<{ r: number; c: number; flips: [number, number][] }> = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const flips = getFlips(b, r, c, player);
      if (flips.length > 0) moves.push({ r, c, flips });
    }
  }
  return moves;
}

export const OthelloGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [board, setBoard] = useState<OthelloDisc[][]>(createOthelloBoard);
  const [turn, setTurn] = useState<0 | 1>(0);
  const [finished, setFinished] = useState(false);

  const counts = board.flat().reduce(
    (acc, v) => {
      if (v === 0) acc.gold++;
      if (v === 1) acc.purple++;
      return acc;
    },
    { gold: 0, purple: 0 }
  );

  const legalPlayerMoves = turn === 0 && !finished ? getLegalMoves(board, 0) : [];

  const finishMatch = (finalBoard: OthelloDisc[][]) => {
    let g = 0;
    let p = 0;
    finalBoard.flat().forEach((v) => {
      if (v === 0) g++;
      if (v === 1) p++;
    });
    setFinished(true);
    const won = g > p;
    if (won) playWinSfx();
    onComplete({
      won,
      summary: `Reversi finished ${g} Gold vs ${p} Purple.`,
    });
  };

  const applyMove = (b: OthelloDisc[][], r: number, c: number, player: 0 | 1, flips: [number, number][]) => {
    const next = b.map((row) => [...row]);
    next[r][c] = player;
    flips.forEach(([fr, fc]) => {
      next[fr][fc] = player;
    });
    return next;
  };

  const handlePlayerClick = (r: number, c: number) => {
    if (turn !== 0 || finished) return;
    const move = legalPlayerMoves.find((m) => m.r === r && m.c === c);
    if (!move) return;
    playMoveSfx();
    const next = applyMove(board, r, c, 0, move.flips);
    setBoard(next);

    const aiMoves = getLegalMoves(next, 1);
    if (aiMoves.length > 0) {
      setTurn(1);
    } else if (getLegalMoves(next, 0).length === 0) {
      finishMatch(next);
    }
  };

  useEffect(() => {
    if (turn !== 1 || finished) return;
    const timer = window.setTimeout(() => {
      const aiMoves = getLegalMoves(board, 1);
      if (aiMoves.length === 0) {
        if (getLegalMoves(board, 0).length === 0) {
          finishMatch(board);
        } else {
          setTurn(0);
        }
        return;
      }
      // Corner-aware scoring
      aiMoves.sort((a, b) => {
        const score = (m: typeof a) => {
          const corner = (m.r === 0 || m.r === 7) && (m.c === 0 || m.c === 7) ? 20 : 0;
          const edge = m.r === 0 || m.r === 7 || m.c === 0 || m.c === 7 ? 5 : 0;
          return m.flips.length + corner + edge;
        };
        return score(b) - score(a);
      });
      const pick = aiMoves[0];
      playMoveSfx();
      const next = applyMove(board, pick.r, pick.c, 1, pick.flips);
      setBoard(next);
      if (getLegalMoves(next, 0).length > 0) {
        setTurn(0);
      } else if (getLegalMoves(next, 1).length === 0) {
        finishMatch(next);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [turn, finished, board]);

  const reset = () => {
    setBoard(createOthelloBoard());
    setTurn(0);
    setFinished(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-4 text-xs font-mono-num">
          <span className="text-[#F3CF65] font-bold">Gold (You): {counts.gold}</span>
          <span className="text-[#C4B5FD] font-bold">Purple (AI): {counts.purple}</span>
        </div>
        <button
          type="button"
          onClick={reset}
          className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#D4AF37] inline-flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </button>
      </div>

      <div className="max-w-sm mx-auto grid grid-cols-8 gap-1 p-2 rounded-2xl bg-[#110D1C] border border-[#D4AF37]/30">
        {board.map((row, r) =>
          row.map((cell, c) => {
            const isLegal = legalPlayerMoves.some((m) => m.r === r && m.c === c);
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                disabled={!isLegal}
                onClick={() => handlePlayerClick(r, c)}
                className={`aspect-square rounded-md border flex items-center justify-center transition-colors ${
                  isLegal
                    ? 'bg-[#211839] border-[#D4AF37]/60 hover:bg-[#2F2252]'
                    : 'bg-[#0A0810] border-white/10'
                }`}
              >
                {cell !== null ? (
                  <span
                    className={`w-4/5 h-4/5 rounded-full ${
                      cell === 0 ? 'bg-[#D4AF37] shadow-inner' : 'bg-[#7C3AED] shadow-inner'
                    }`}
                  />
                ) : isLegal ? (
                  <span className="w-2 h-2 rounded-full bg-[#F3CF65]/70" />
                ) : null}
              </button>
            );
          })
        )}
      </div>

      {finished && (
        <div className="text-center text-sm font-bold text-[#F3CF65]">
          {counts.gold > counts.purple ? 'Victory! You control the Velvet Court!' : 'Match complete! Click Reset to play again.'}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   3. ROYAL CHECKERS (8x8)
   ============================================================================ */
interface CheckerPiece {
  owner: 0 | 1; // 0 = Player (bottom moving up), 1 = AI (top moving down)
  king: boolean;
}

function initCheckers(): (CheckerPiece | null)[][] {
  const b: (CheckerPiece | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) {
        if (r < 3) b[r][c] = { owner: 1, king: false };
        if (r > 4) b[r][c] = { owner: 0, king: false };
      }
    }
  }
  return b;
}

interface CheckerMove {
  fromR: number;
  fromC: number;
  toR: number;
  toC: number;
  capR?: number;
  capC?: number;
}

function getCheckerMoves(b: (CheckerPiece | null)[][], owner: 0 | 1): CheckerMove[] {
  const captures: CheckerMove[] = [];
  const regulars: CheckerMove[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p || p.owner !== owner) continue;
      const dirs = p.king ? [-1, 1] : owner === 0 ? [-1] : [1];
      for (const dr of dirs) {
        for (const dc of [-1, 1]) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            if (b[nr][nc] === null) {
              regulars.push({ fromR: r, fromC: c, toR: nr, toC: nc });
            } else if (b[nr][nc]?.owner !== owner) {
              const jr = nr + dr;
              const jc = nc + dc;
              if (jr >= 0 && jr < 8 && jc >= 0 && jc < 8 && b[jr][jc] === null) {
                captures.push({ fromR: r, fromC: c, toR: jr, toC: jc, capR: nr, capC: nc });
              }
            }
          }
        }
      }
    }
  }
  return captures.length > 0 ? captures : regulars;
}

export const CheckersGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [board, setBoard] = useState<(CheckerPiece | null)[][]>(initCheckers);
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [turn, setTurn] = useState<0 | 1>(0);
  const [winner, setWinner] = useState<0 | 1 | null>(null);

  const playerMoves = turn === 0 && winner === null ? getCheckerMoves(board, 0) : [];

  const executeMove = (b: (CheckerPiece | null)[][], move: CheckerMove) => {
    const next = b.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
    const piece = next[move.fromR][move.fromC]!;
    next[move.fromR][move.fromC] = null;
    if (move.capR !== undefined && move.capC !== undefined) {
      next[move.capR][move.capC] = null;
    }
    if ((piece.owner === 0 && move.toR === 0) || (piece.owner === 1 && move.toR === 7)) {
      piece.king = true;
    }
    next[move.toR][move.toC] = piece;
    return next;
  };

  const handleCellClick = (r: number, c: number) => {
    if (turn !== 0 || winner !== null) return;
    if (selected) {
      const move = playerMoves.find(
        (m) => m.fromR === selected[0] && m.fromC === selected[1] && m.toR === r && m.toC === c
      );
      if (move) {
        playMoveSfx();
        const next = executeMove(board, move);
        setSelected(null);
        setBoard(next);
        const aiMoves = getCheckerMoves(next, 1);
        if (aiMoves.length === 0) {
          setWinner(0);
          playWinSfx();
          onComplete({ won: true, summary: 'Won Royal Checkers!' });
        } else {
          setTurn(1);
        }
        return;
      }
    }
    if (board[r][c]?.owner === 0 && playerMoves.some((m) => m.fromR === r && m.fromC === c)) {
      setSelected([r, c]);
    } else {
      setSelected(null);
    }
  };

  useEffect(() => {
    if (turn !== 1 || winner !== null) return;
    const timer = window.setTimeout(() => {
      const aiMoves = getCheckerMoves(board, 1);
      if (aiMoves.length === 0) {
        setWinner(0);
        playWinSfx();
        onComplete({ won: true, summary: 'Won Royal Checkers!' });
        return;
      }
      const pick = aiMoves[Math.floor(Math.random() * aiMoves.length)];
      playMoveSfx();
      const next = executeMove(board, pick);
      setBoard(next);
      if (getCheckerMoves(next, 0).length === 0) {
        setWinner(1);
        onComplete({ won: false, summary: 'Royal AI won Checkers.' });
      } else {
        setTurn(0);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [turn, winner, board]);

  const reset = () => {
    setBoard(initCheckers());
    setSelected(null);
    setTurn(0);
    setWinner(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-sm font-semibold text-white">
          {winner === 0
            ? 'Victory! You cleared the board!'
            : winner === 1
            ? 'Royal AI wins Checkers.'
            : turn === 0
            ? 'Your turn (Gold pieces · captures mandatory)'
            : 'Royal AI moving...'}
        </div>
        <button
          type="button"
          onClick={reset}
          className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#D4AF37] inline-flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </button>
      </div>

      <div className="max-w-sm mx-auto grid grid-cols-8 p-2 rounded-2xl bg-[#110D1C] border border-[#D4AF37]/30 overflow-hidden">
        {board.map((row, r) =>
          row.map((cell, c) => {
            const darkSquare = (r + c) % 2 === 1;
            const isSel = selected?.[0] === r && selected?.[1] === c;
            const isTarget =
              selected &&
              playerMoves.some((m) => m.fromR === selected[0] && m.fromC === selected[1] && m.toR === r && m.toC === c);
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => handleCellClick(r, c)}
                className={`aspect-square flex items-center justify-center relative ${
                  darkSquare ? 'bg-[#1B142C]' : 'bg-[#0C0914]'
                } ${isSel ? 'ring-2 ring-[#F3CF65] z-10' : ''}`}
              >
                {cell && (
                  <span
                    className={`w-4/5 h-4/5 rounded-full flex items-center justify-center text-[10px] font-bold border ${
                      cell.owner === 0
                        ? 'bg-[#D4AF37] border-[#F3CF65] text-[#09080D]'
                        : 'bg-[#7C3AED] border-[#C4B5FD] text-white'
                    }`}
                  >
                    {cell.king && <Crown className="w-3 h-3" />}
                  </span>
                )}
                {!cell && isTarget && <span className="w-3 h-3 rounded-full bg-emerald-400" />}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

/* ============================================================================
   4. NIM STONES DUEL (Rows: 3, 5, 7)
   ============================================================================ */
export const NimStonesGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [rows, setRows] = useState<number[]>([3, 5, 7]);
  const [turn, setTurn] = useState<0 | 1>(0);
  const [winner, setWinner] = useState<0 | 1 | null>(null);
  const [status, setStatus] = useState('Click any stone in a row to remove it and everything to its right.');

  const takeFromRow = (rowIdx: number, countToLeave: number) => {
    if (turn !== 0 || winner !== null) return;
    if (countToLeave >= rows[rowIdx]) return;
    playMoveSfx();
    const next = [...rows];
    const taken = next[rowIdx] - countToLeave;
    next[rowIdx] = countToLeave;
    setRows(next);

    if (next.every((v) => v === 0)) {
      setWinner(0);
      playWinSfx();
      setStatus('You took the final stone — Victory!');
      onComplete({ won: true, summary: 'Won Nim Stones Duel!' });
    } else {
      setStatus(`You removed ${taken} stone(s) from Row ${rowIdx + 1}.`);
      setTurn(1);
    }
  };

  useEffect(() => {
    if (turn !== 1 || winner !== null) return;
    const timer = window.setTimeout(() => {
      const nimSum = rows.reduce((a, b) => a ^ b, 0);
      const next = [...rows];
      let moved = false;

      if (nimSum !== 0) {
        for (let i = 0; i < next.length; i++) {
          const target = next[i] ^ nimSum;
          if (target < next[i]) {
            const taken = next[i] - target;
            next[i] = target;
            setStatus(`Royal AI removed ${taken} stone(s) from Row ${i + 1}.`);
            moved = true;
            break;
          }
        }
      }
      if (!moved) {
        const nonEmpty = next.map((v, i) => (v > 0 ? i : -1)).filter((i) => i !== -1);
        if (nonEmpty.length > 0) {
          const r = nonEmpty[0];
          next[r] -= 1;
          setStatus(`Royal AI removed 1 stone from Row ${r + 1}.`);
        }
      }

      playMoveSfx();
      setRows(next);
      if (next.every((v) => v === 0)) {
        setWinner(1);
        setStatus('Royal AI claimed the last stone.');
        onComplete({ won: false, summary: 'Royal AI won Nim Stones.' });
      } else {
        setTurn(0);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [turn, winner, rows]);

  const reset = () => {
    setRows([3, 5, 7]);
    setTurn(0);
    setWinner(null);
    setStatus('Take 1 or more stones from a single row. Last stone wins!');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs sm:text-sm text-[#E6DFF5]">{status}</p>
        <button
          type="button"
          onClick={reset}
          className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#D4AF37] inline-flex items-center gap-1.5 shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </button>
      </div>

      <div className="p-5 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/25 space-y-4 max-w-md mx-auto">
        {rows.map((count, rIdx) => (
          <div key={rIdx} className="flex items-center justify-center gap-2 min-h-[44px]">
            {count === 0 ? (
              <span className="text-xs text-[#685F80]">Row {rIdx + 1} cleared</span>
            ) : (
              Array.from({ length: count }, (_, sIdx) => (
                <button
                  key={sIdx}
                  type="button"
                  disabled={turn !== 0 || winner !== null}
                  onClick={() => takeFromRow(rIdx, sIdx)}
                  className="w-9 h-9 rounded-full bg-gradient-to-br from-[#F3CF65] to-[#B68B22] hover:scale-110 transition-transform shadow-md flex items-center justify-center text-xs font-bold text-[#09080D]"
                  title={`Remove ${count - sIdx} stones`}
                >
                  ◆
                </button>
              ))
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
   5. GOLD MANCALA (6 pits + store per side)
   ============================================================================ */
// Indices 0..5 = Player pits, 6 = Player Store, 7..12 = AI pits, 13 = AI Store
function initMancala(): number[] {
  return [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];
}

export const MancalaGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [pits, setPits] = useState<number[]>(initMancala);
  const [turn, setTurn] = useState<0 | 1>(0);
  const [finished, setFinished] = useState(false);
  const [msg, setMsg] = useState('Your turn — tap one of your bottom 6 pits to sow gems.');

  const sow = (board: number[], startIdx: number, player: 0 | 1): { next: number[]; extraTurn: boolean; ended: boolean } => {
    const next = [...board];
    let gems = next[startIdx];
    next[startIdx] = 0;
    let idx = startIdx;

    while (gems > 0) {
      idx = (idx + 1) % 14;
      if (player === 0 && idx === 13) continue;
      if (player === 1 && idx === 6) continue;
      next[idx] += 1;
      gems -= 1;
    }

    const extraTurn = (player === 0 && idx === 6) || (player === 1 && idx === 13);

    // Opposite capture
    if (!extraTurn && next[idx] === 1) {
      if (player === 0 && idx >= 0 && idx <= 5) {
        const opp = 12 - idx;
        if (next[opp] > 0) {
          next[6] += next[opp] + 1;
          next[opp] = 0;
          next[idx] = 0;
        }
      } else if (player === 1 && idx >= 7 && idx <= 12) {
        const opp = 12 - idx;
        if (next[opp] > 0) {
          next[13] += next[opp] + 1;
          next[opp] = 0;
          next[idx] = 0;
        }
      }
    }

    const pEmpty = next.slice(0, 6).every((v) => v === 0);
    const aEmpty = next.slice(7, 13).every((v) => v === 0);
    if (pEmpty || aEmpty) {
      for (let i = 0; i < 6; i++) {
        next[6] += next[i];
        next[i] = 0;
      }
      for (let i = 7; i < 13; i++) {
        next[13] += next[i];
        next[i] = 0;
      }
      return { next, extraTurn: false, ended: true };
    }
    return { next, extraTurn, ended: false };
  };

  const finishMancala = (finalPits: number[]) => {
    setFinished(true);
    const won = finalPits[6] > finalPits[13];
    if (won) playWinSfx();
    setMsg(won ? `You won ${finalPits[6]} to ${finalPits[13]}!` : `Final score: You ${finalPits[6]} · AI ${finalPits[13]}`);
    onComplete({ won, summary: `Mancala finished ${finalPits[6]} - ${finalPits[13]}.` });
  };

  const handlePlayerPit = (idx: number) => {
    if (turn !== 0 || finished || pits[idx] === 0) return;
    playMoveSfx();
    const { next, extraTurn, ended } = sow(pits, idx, 0);
    setPits(next);
    if (ended) {
      finishMancala(next);
    } else if (extraTurn) {
      setMsg('Bonus turn! You landed in your Gold Store.');
    } else {
      setMsg('Royal AI is sowing...');
      setTurn(1);
    }
  };

  useEffect(() => {
    if (turn !== 1 || finished) return;
    const timer = window.setTimeout(() => {
      const valid = [7, 8, 9, 10, 11, 12].filter((i) => pits[i] > 0);
      if (valid.length === 0) return;
      // Prefer pit that lands in AI store (13)
      const bonusPit = valid.find((i) => (i + pits[i]) % 14 === 13);
      const pick = bonusPit ?? valid[Math.floor(Math.random() * valid.length)];
      playMoveSfx();
      const { next, extraTurn, ended } = sow(pits, pick, 1);
      setPits(next);
      if (ended) {
        finishMancala(next);
      } else if (extraTurn) {
        setMsg('Royal AI earned a bonus turn!');
        setTurn(1);
      } else {
        setMsg('Your turn — tap one of your bottom pits.');
        setTurn(0);
      }
    }, 550);
    return () => clearTimeout(timer);
  }, [turn, finished, pits]);

  const reset = () => {
    setPits(initMancala());
    setTurn(0);
    setFinished(false);
    setMsg('Your turn — tap one of your bottom 6 pits to sow gems.');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs sm:text-sm text-[#E6DFF5]">{msg}</p>
        <button
          type="button"
          onClick={reset}
          className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#D4AF37] inline-flex items-center gap-1.5 shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </button>
      </div>

      <div className="p-3 sm:p-4 rounded-2xl bg-[#110D1C] border border-[#D4AF37]/30 grid grid-cols-8 gap-2 items-center max-w-xl mx-auto">
        {/* AI Store (13) */}
        <div className="col-span-1 h-28 rounded-xl bg-[#1D1533] border border-[#7C3AED]/40 flex flex-col items-center justify-center">
          <span className="text-[10px] text-[#C4B5FD]">AI</span>
          <span className="font-mono-num text-xl font-bold text-white">{pits[13]}</span>
        </div>

        {/* Center 6x2 Pits */}
        <div className="col-span-6 space-y-2">
          <div className="grid grid-cols-6 gap-1.5">
            {[12, 11, 10, 9, 8, 7].map((idx) => (
              <div
                key={idx}
                className="h-12 rounded-xl bg-[#09080D] border border-white/10 flex items-center justify-center font-mono-num text-sm font-semibold text-[#C4B5FD]"
              >
                {pits[idx]}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <button
                key={idx}
                type="button"
                disabled={turn !== 0 || finished || pits[idx] === 0}
                onClick={() => handlePlayerPit(idx)}
                className="h-12 rounded-xl bg-[#1A132B] hover:bg-[#D4AF37] hover:text-[#09080D] border border-[#D4AF37]/40 font-mono-num text-sm font-bold text-[#F3CF65] disabled:opacity-35 transition-colors"
              >
                {pits[idx]}
              </button>
            ))}
          </div>
        </div>

        {/* Player Store (6) */}
        <div className="col-span-1 h-28 rounded-xl bg-[#261D0D] border border-[#D4AF37]/60 flex flex-col items-center justify-center">
          <span className="text-[10px] text-[#F3CF65]">You</span>
          <span className="font-mono-num text-xl font-bold text-[#F3CF65]">{pits[6]}</span>
        </div>
      </div>
    </div>
  );
};
