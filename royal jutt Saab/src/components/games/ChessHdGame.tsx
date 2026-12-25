import React, { useEffect, useMemo, useState } from 'react';
import { Bot, FlipVertical, RotateCcw, Users } from 'lucide-react';
import { playChessMoveSfx, playLoseSfx, playWinSfx } from '../../services/sfx';
import type { GameRoomSnapshot } from '../../shared/types';
import type { SoloGameProps } from './gameShared';

interface ChessHdGameProps extends SoloGameProps {
  roomSnapshot?: GameRoomSnapshot | null;
  currentUserId?: string;
  onSendRoomAction?: (action: Record<string, unknown>) => void;
}

type PieceColor = 'w' | 'b';
type Board = (string | null)[][];

interface LocalChessState {
  board: Board;
  turn: PieceColor;
  castling: { wK: boolean; wQ: boolean; bK: boolean; bQ: boolean };
  enPassant: [number, number] | null;
  inCheck: PieceColor | null;
  lastMove: { from: [number, number]; to: [number, number] } | null;
  history: string[];
}

interface ChessMove {
  from: [number, number];
  to: [number, number];
  promo?: 'Q' | 'R' | 'B' | 'N';
}

function initialBoard(): Board {
  return [
    ['bR', 'bN', 'bB', 'bQ', 'bK', 'bB', 'bN', 'bR'],
    ['bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP'],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    ['wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP'],
    ['wR', 'wN', 'wB', 'wQ', 'wK', 'wB', 'wN', 'wR'],
  ];
}

function createFreshChess(): LocalChessState {
  return {
    board: initialBoard(),
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
    inCheck: null,
    lastMove: null,
    history: [],
  };
}

function isAttacked(board: Board, r: number, c: number, byColor: PieceColor): boolean {
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const pr = r + pawnDir;
    const pc = c + dc;
    if (pr >= 0 && pr < 8 && pc >= 0 && pc < 8 && board[pr][pc] === `${byColor}P`) return true;
  }
  for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc] === `${byColor}N`) return true;
  }
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc] === `${byColor}K`) return true;
    }
  }
  for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[nr][nc];
      if (p) {
        if (p[0] === byColor && (p[1] === 'R' || p[1] === 'Q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }
  for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[nr][nc];
      if (p) {
        if (p[0] === byColor && (p[1] === 'B' || p[1] === 'Q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }
  return false;
}

function findKing(board: Board, color: PieceColor): [number, number] | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === `${color}K`) return [r, c];
    }
  }
  return null;
}

function applyMove(state: LocalChessState, mv: ChessMove): LocalChessState {
  const board = state.board.map((row) => [...row]);
  const [fr, fc] = mv.from;
  const [tr, tc] = mv.to;
  const piece = board[fr][fc]!;
  const color = piece[0] as PieceColor;
  const kind = piece[1];
  const captured = board[tr][tc];
  const castling = { ...state.castling };
  let enPassant: [number, number] | null = null;

  board[fr][fc] = null;
  if (kind === 'P' && state.enPassant && tr === state.enPassant[0] && tc === state.enPassant[1] && !captured) {
    board[fr][tc] = null;
  }
  if (kind === 'P' && Math.abs(tr - fr) === 2) {
    enPassant = [(fr + tr) / 2, fc];
  }
  if (kind === 'K' && Math.abs(tc - fc) === 2) {
    const hr = color === 'w' ? 7 : 0;
    if (tc === 6) {
      board[hr][5] = board[hr][7];
      board[hr][7] = null;
    } else if (tc === 2) {
      board[hr][3] = board[hr][0];
      board[hr][0] = null;
    }
  }

  const finalKind = kind === 'P' && (tr === 0 || tr === 7) ? (mv.promo || 'Q') : kind;
  board[tr][tc] = `${color}${finalKind}`;

  if (piece === 'wK') { castling.wK = false; castling.wQ = false; }
  if (piece === 'bK') { castling.bK = false; castling.bQ = false; }
  if (fr === 7 && fc === 0) castling.wQ = false;
  if (fr === 7 && fc === 7) castling.wK = false;
  if (fr === 0 && fc === 0) castling.bQ = false;
  if (fr === 0 && fc === 7) castling.bK = false;
  if (tr === 7 && tc === 0) castling.wQ = false;
  if (tr === 7 && tc === 7) castling.wK = false;
  if (tr === 0 && tc === 0) castling.bQ = false;
  if (tr === 0 && tc === 7) castling.bK = false;

  const nextTurn: PieceColor = color === 'w' ? 'b' : 'w';
  const oppK = findKing(board, nextTurn);
  const inCheck = oppK && isAttacked(board, oppK[0], oppK[1], color) ? nextTurn : null;

  const files = 'abcdefgh';
  const nota = `${kind === 'P' ? '' : kind}${files[fc]}${8 - fr}${captured ? 'x' : '-'}${files[tc]}${8 - tr}`;
  return {
    board,
    turn: nextTurn,
    castling,
    enPassant,
    inCheck,
    lastMove: { from: [fr, fc], to: [tr, tc] },
    history: [...state.history, nota],
  };
}

function getLegalMoves(state: LocalChessState): ChessMove[] {
  const { board, turn, castling, enPassant } = state;
  const opp: PieceColor = turn === 'w' ? 'b' : 'w';
  const pseudo: ChessMove[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece[0] !== turn) continue;
      const kind = piece[1];
      if (kind === 'P') {
        const dir = turn === 'w' ? -1 : 1;
        const sr = turn === 'w' ? 6 : 1;
        const r1 = r + dir;
        if (r1 >= 0 && r1 < 8 && !board[r1][c]) {
          pseudo.push({ from: [r, c], to: [r1, c] });
          const r2 = r + 2 * dir;
          if (r === sr && !board[r2][c]) pseudo.push({ from: [r, c], to: [r2, c] });
        }
        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (r1 >= 0 && r1 < 8 && nc >= 0 && nc < 8) {
            const t = board[r1][nc];
            if ((t && t[0] === opp) || (enPassant && enPassant[0] === r1 && enPassant[1] === nc)) {
              pseudo.push({ from: [r, c], to: [r1, nc] });
            }
          }
        }
      } else if (kind === 'N') {
        for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc]?.[0] !== turn) {
            pseudo.push({ from: [r, c], to: [nr, nc] });
          }
        }
      } else if (kind === 'B' || kind === 'R' || kind === 'Q') {
        const dirs: number[][] = [];
        if (kind === 'B' || kind === 'Q') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
        if (kind === 'R' || kind === 'Q') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            const t = board[nr][nc];
            if (!t) pseudo.push({ from: [r, c], to: [nr, nc] });
            else {
              if (t[0] === opp) pseudo.push({ from: [r, c], to: [nr, nc] });
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      } else if (kind === 'K') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc]?.[0] !== turn) {
              pseudo.push({ from: [r, c], to: [nr, nc] });
            }
          }
        }
        const hr = turn === 'w' ? 7 : 0;
        if (r === hr && c === 4 && !isAttacked(board, hr, 4, opp)) {
          if ((turn === 'w' ? castling.wK : castling.bK) && !board[hr][5] && !board[hr][6] && board[hr][7] === `${turn}R`) {
            if (!isAttacked(board, hr, 5, opp) && !isAttacked(board, hr, 6, opp)) pseudo.push({ from: [hr, 4], to: [hr, 6] });
          }
          if ((turn === 'w' ? castling.wQ : castling.bQ) && !board[hr][3] && !board[hr][2] && !board[hr][1] && board[hr][0] === `${turn}R`) {
            if (!isAttacked(board, hr, 3, opp) && !isAttacked(board, hr, 2, opp)) pseudo.push({ from: [hr, 4], to: [hr, 2] });
          }
        }
      }
    }
  }

  return pseudo.filter((mv) => {
    const next = applyMove(state, mv);
    const kp = findKing(next.board, turn);
    return kp ? !isAttacked(next.board, kp[0], kp[1], opp) : false;
  });
}

const PIECE_GLYPHS: Record<string, string> = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
};
const VALS: Record<string, number> = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

function evalBoard(board: Board, pov: PieceColor): number {
  let s = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const v = VALS[p[1]] + ((3.5 - Math.abs(r - 3.5)) + (3.5 - Math.abs(c - 3.5))) * 5;
      s += p[0] === pov ? v : -v;
    }
  }
  return s;
}

function pickAiMove(state: LocalChessState, level: 1 | 2 | 3): ChessMove | null {
  const moves = getLegalMoves(state);
  if (moves.length === 0) return null;
  if (level === 1 && Math.random() < 0.35) return moves[Math.floor(Math.random() * moves.length)];

  const pov = state.turn;
  let best = moves[0];
  let bestScore = -Infinity;
  for (const mv of moves) {
    const s1 = applyMove(state, mv);
    const replies = level >= 2 ? getLegalMoves(s1) : [];
    let score = evalBoard(s1.board, pov);
    if (replies.length === 0 && level >= 2) {
      score = s1.inCheck ? 99999 : 0;
    } else if (level >= 2) {
      let worst = Infinity;
      const slice = level === 3 ? replies.slice(0, 28) : replies.slice(0, 14);
      for (const rm of slice) {
        const s2 = applyMove(s1, rm);
        const sc = evalBoard(s2.board, pov);
        if (sc < worst) worst = sc;
      }
      score = worst;
    }
    if (score + Math.random() * 4 > bestScore) {
      bestScore = score;
      best = mv;
    }
  }
  return best;
}

export const ChessHdGame: React.FC<ChessHdGameProps> = ({
  onComplete,
  roomSnapshot,
  currentUserId,
  onSendRoomAction,
}) => {
  const isOnline = Boolean(roomSnapshot && roomSnapshot.gameId === 'chess_hd' && roomSnapshot.status !== 'waiting');

  const [aiLevel, setAiLevel] = useState<1 | 2 | 3>(2);
  const [soloState, setSoloState] = useState<LocalChessState>(createFreshChess);
  const [soloOutcome, setSoloOutcome] = useState<string | null>(null);
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [pendingPromo, setPendingPromo] = useState<{ from: [number, number]; to: [number, number] } | null>(null);

  const onlineMySeat = isOnline && roomSnapshot ? roomSnapshot.players.findIndex((p) => p.userId === currentUserId) : 0;
  const myColor: PieceColor = isOnline ? (onlineMySeat === 1 ? 'b' : 'w') : 'w';

  const activeState: LocalChessState = useMemo(() => {
    if (isOnline && roomSnapshot) {
      const s = roomSnapshot.state as unknown as Partial<LocalChessState>;
      if (Array.isArray(s.board)) {
        return {
          board: s.board,
          turn: s.turn || 'w',
          castling: s.castling || { wK: true, wQ: true, bK: true, bQ: true },
          enPassant: s.enPassant ?? null,
          inCheck: s.inCheck ?? null,
          lastMove: s.lastMove ?? null,
          history: s.history || [],
        };
      }
    }
    return soloState;
  }, [isOnline, roomSnapshot, soloState]);

  const legalMoves = useMemo(() => getLegalMoves(activeState), [activeState]);
  const isFinished = isOnline ? roomSnapshot?.status === 'finished' : Boolean(soloOutcome);
  const isMyTurn = !isFinished && activeState.turn === myColor;

  const resetSolo = () => {
    setSoloState(createFreshChess());
    setSoloOutcome(null);
    setSelected(null);
    setPendingPromo(null);
  };

  // AI Turn in Solo mode
  useEffect(() => {
    if (isOnline || soloOutcome || soloState.turn !== 'b') return;
    const timer = setTimeout(() => {
      const mv = pickAiMove(soloState, aiLevel);
      if (!mv) return;
      const isCapture = Boolean(soloState.board[mv.to[0]][mv.to[1]]);
      const next = applyMove(soloState, mv);
      playChessMoveSfx(isCapture);
      setSoloState(next);

      const nextLegal = getLegalMoves(next);
      if (nextLegal.length === 0) {
        if (next.inCheck) {
          setSoloOutcome('Checkmate! Royal AI Wins.');
          playLoseSfx();
          onComplete({ won: false, summary: 'Checkmated by Royal Chess AI' });
        } else {
          setSoloOutcome('Stalemate Draw!');
          onComplete({ won: false, summary: 'Chess Stalemate Draw' });
        }
      }
    }, 520);
    return () => clearTimeout(timer);
  }, [isOnline, soloOutcome, soloState, aiLevel, onComplete]);

  const commitMove = (from: [number, number], to: [number, number], promo: 'Q' | 'R' | 'B' | 'N' = 'Q') => {
    setSelected(null);
    setPendingPromo(null);
    const isCapture = Boolean(activeState.board[to[0]][to[1]]);
    playChessMoveSfx(isCapture);

    if (isOnline && onSendRoomAction) {
      onSendRoomAction({ from, to, promo });
      return;
    }

    const next = applyMove(soloState, { from, to, promo });
    setSoloState(next);
    const nextLegal = getLegalMoves(next);
    if (nextLegal.length === 0) {
      if (next.inCheck) {
        setSoloOutcome('Checkmate! You Win!');
        playWinSfx();
        onComplete({ won: true, summary: `Checkmated Royal Chess AI (Lv.${aiLevel})` });
      } else {
        setSoloOutcome('Stalemate Draw!');
        onComplete({ won: false, summary: 'Chess Stalemate Draw' });
      }
    }
  };

  const handleSquareTap = (r: number, c: number) => {
    if (!isMyTurn || pendingPromo) return;
    const clickedPiece = activeState.board[r][c];

    if (selected) {
      const found = legalMoves.find(
        (m) => m.from[0] === selected[0] && m.from[1] === selected[1] && m.to[0] === r && m.to[1] === c
      );
      if (found) {
        const movingPiece = activeState.board[selected[0]][selected[1]];
        if (movingPiece?.[1] === 'P' && (r === 0 || r === 7)) {
          setPendingPromo({ from: selected, to: [r, c] });
        } else {
          commitMove(selected, [r, c]);
        }
        return;
      }
    }

    if (clickedPiece && clickedPiece[0] === myColor) {
      setSelected([r, c]);
    } else {
      setSelected(null);
    }
  };

  const selectedTargets = useMemo(() => {
    const map = new Map<string, boolean>();
    if (!selected) return map;
    for (const m of legalMoves) {
      if (m.from[0] === selected[0] && m.from[1] === selected[1]) {
        map.set(`${m.to[0]},${m.to[1]}`, Boolean(activeState.board[m.to[0]][m.to[1]]));
      }
    }
    return map;
  }, [selected, legalMoves, activeState.board]);

  const rows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161224] border border-[#D4AF37]/30 text-xs font-bold text-[#F3CF65]">
            {isOnline ? <Users className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
            {isOnline ? `Online Chess (${myColor === 'w' ? 'White' : 'Black'})` : 'Chess vs Royal AI'}
          </span>
          {!isOnline && (
            <div className="flex gap-1">
              {([1, 2, 3] as const).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setAiLevel(lv)}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold border ${
                    aiLevel === lv
                      ? 'bg-[#D4AF37] text-[#0B0912] border-[#F3CF65]'
                      : 'bg-[#161224] text-[#A89EC0] border-white/10'
                  }`}
                >
                  Lv.{lv}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="min-h-[36px] px-2.5 rounded-lg bg-[#161224] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1"
          >
            <FlipVertical className="w-3.5 h-3.5" />
            Flip
          </button>
          {!isOnline && (
            <button
              type="button"
              onClick={resetSolo}
              className="min-h-[36px] px-3 rounded-lg bg-[#161224] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New
            </button>
          )}
        </div>
      </div>

      {/* Status Banner */}
      <div className="px-3 py-2 rounded-xl bg-[#161224] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-[#F3CF65]">
          {isOnline
            ? roomSnapshot?.winnerName
              ? `🏆 ${roomSnapshot.winnerName} Wins!`
              : activeState.turn === 'w'
                ? 'White to Move'
                : 'Black to Move'
            : soloOutcome || (activeState.turn === 'w' ? 'Your Move (Gold/White)' : 'Royal AI Thinking...')}
        </span>
        {activeState.inCheck && <span className="text-rose-400 font-extrabold">CHECK!</span>}
      </div>

      {/* 8x8 Board */}
      <div className="relative w-full max-w-[440px] mx-auto aspect-square rounded-2xl overflow-hidden border-2 border-[#D4AF37]/60 shadow-2xl grid grid-cols-8">
        {rows.map((r) =>
          cols.map((c) => {
            const isLight = (r + c) % 2 === 0;
            const piece = activeState.board[r][c];
            const isSel = selected?.[0] === r && selected?.[1] === c;
            const isLast =
              (activeState.lastMove?.from[0] === r && activeState.lastMove?.from[1] === c) ||
              (activeState.lastMove?.to[0] === r && activeState.lastMove?.to[1] === c);
            const targetKey = `${r},${c}`;
            const isLegalTarget = selectedTargets.has(targetKey);
            const isCaptureTarget = selectedTargets.get(targetKey) === true;
            const isKingCheck = piece === `${activeState.inCheck}K`;

            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => handleSquareTap(r, c)}
                className={`relative aspect-square flex items-center justify-center text-[26px] sm:text-[32px] select-none transition-colors ${
                  isKingCheck
                    ? 'bg-rose-600/80'
                    : isSel
                      ? 'bg-[#D4AF37]/75'
                      : isLast
                        ? isLight
                          ? 'bg-[#6F58A8]'
                          : 'bg-[#48367A]'
                        : isLight
                          ? 'bg-[#3C2F5A]'
                          : 'bg-[#1B142C]'
                }`}
              >
                {isLegalTarget && !isCaptureTarget && (
                  <span className="w-3 h-3 rounded-full bg-[#F3CF65]/80 pointer-events-none" />
                )}
                {isLegalTarget && isCaptureTarget && (
                  <span className="absolute inset-1 rounded-full border-2 border-rose-400 pointer-events-none" />
                )}
                {piece && (
                  <span
                    className={`leading-none drop-shadow ${
                      piece[0] === 'w' ? 'text-[#FFE69A]' : 'text-[#130D21] drop-shadow-[0_1px_1px_rgba(255,255,255,0.45)]'
                    }`}
                  >
                    {PIECE_GLYPHS[piece]}
                  </span>
                )}
              </button>
            );
          })
        )}

        {/* Pawn Promotion Picker Overlay */}
        {pendingPromo && (
          <div className="absolute inset-0 bg-[#0B0912]/85 flex flex-col items-center justify-center p-4 gap-3 z-10">
            <p className="text-sm font-bold text-[#F3CF65]">Choose Pawn Promotion</p>
            <div className="flex gap-2">
              {(['Q', 'R', 'B', 'N'] as const).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  onClick={() => commitMove(pendingPromo.from, pendingPromo.to, promo)}
                  className="w-14 h-14 rounded-xl bg-[#1F1735] border-2 border-[#D4AF37] text-3xl text-[#FFE69A] hover:bg-[#D4AF37] hover:text-[#0B0912]"
                >
                  {PIECE_GLYPHS[`${myColor}${promo}`]}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Move History Strip */}
      {activeState.history.length > 0 && (
        <div className="p-2.5 rounded-xl bg-[#161224] border border-white/10 text-[11px] text-[#C4B5FD] flex gap-2 overflow-x-auto whitespace-nowrap">
          <span className="text-[#F3CF65] font-bold shrink-0">Moves:</span>
          {activeState.history.slice(-14).map((m, i) => (
            <span key={i} className="px-1.5 py-0.5 rounded bg-white/5 font-mono-num">
              {m}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
