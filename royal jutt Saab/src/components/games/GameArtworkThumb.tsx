import React from 'react';
import dragonTigerImg from '../../assets/images/dragon_tiger_icon_1797604840134.jpg';
import greedyFeastImg from '../../assets/images/greedy_feast_icon_1797604840585.jpg';
import luckySevenImg from '../../assets/images/lucky_seven_icon_1797604840296.jpg';
import royalLudoImg from '../../assets/images/royal_ludo_icon_1797604840967.jpg';
import teenPattiImg from '../../assets/images/teen_patti_icon_1797604839824.jpg';
import crownCrestImg from '../../assets/images/royal_jutt_crest_1797175834249.jpg';
import emperorImg from '../../assets/images/avatar_emperor_1797175835998.jpg';
import cloudKingdomImg from '../../assets/images/cp_cloud_kingdom_1797471065994.jpg';
import greedyLionMascotImg from '../../assets/images/greedy_lion_mascot_1798111669779.jpg';

const PHOTO_ARTWORK_MAP: Record<string, string> = {
  dragontiger: dragonTigerImg,
  ludo_hd: royalLudoImg,
  ludo: royalLudoImg,
  teenpatti: teenPattiImg,
  fruitwheel: luckySevenImg,
  lucky_77: luckySevenImg,
  bigeater: greedyFeastImg,
  greedylion: greedyLionMascotImg,
  color_crown: crownCrestImg,
  chess_hd: emperorImg,
  snakes_ladders: cloudKingdomImg,
};

interface VectorGameVisual {
  gradient: string;
  accent: string;
  glyph: string;
  subGlyph?: string;
  tag: string;
}

const VECTOR_ARTWORK_MAP: Record<string, VectorGameVisual> = {
  carrom_hd: {
    gradient: 'from-[#78350F] via-[#B45309] to-[#451A03]',
    accent: '#FDE047',
    glyph: '◎',
    subGlyph: '🔴',
    tag: 'CARROM',
  },
  pool_8ball: {
    gradient: 'from-[#064E3B] via-[#065F46] to-[#022C22]',
    accent: '#34D399',
    glyph: '🎱',
    subGlyph: '★',
    tag: '8 BALL',
  },
  dominoes_hd: {
    gradient: 'from-[#1E293B] via-[#334155] to-[#0F172A]',
    accent: '#F8FAFC',
    glyph: '🁡',
    subGlyph: '✦',
    tag: 'DOMINO',
  },
  tictactoe: {
    gradient: 'from-[#4C1D95] via-[#6D28D9] to-[#1E1B4B]',
    accent: '#FDE047',
    glyph: '👑',
    subGlyph: '💎',
    tag: 'CONNECT',
  },
  dice: {
    gradient: 'from-[#991B1B] via-[#B91C1C] to-[#450A0A]',
    accent: '#FDE047',
    glyph: '🎲',
    subGlyph: '7',
    tag: 'DICE',
  },
  connect4: {
    gradient: 'from-[#1D4ED8] via-[#1E40AF] to-[#172554]',
    accent: '#FACC15',
    glyph: '🟡',
    subGlyph: '🟣',
    tag: '4-ROW',
  },
  othello: {
    gradient: 'from-[#065F46] via-[#047857] to-[#022C22]',
    accent: '#FDE047',
    glyph: '⚫',
    subGlyph: '⚪',
    tag: 'REVERSI',
  },
  checkers: {
    gradient: 'from-[#7C2D12] via-[#9A3412] to-[#431407]',
    accent: '#FBBF24',
    glyph: '♛',
    subGlyph: '◆',
    tag: 'CHECKERS',
  },
  nim: {
    gradient: 'from-[#312E81] via-[#4338CA] to-[#1E1B4B]',
    accent: '#38BDF8',
    glyph: '💎',
    subGlyph: '◈',
    tag: 'NIM',
  },
  mancala: {
    gradient: 'from-[#713F12] via-[#854D0E] to-[#422006]',
    accent: '#FDE047',
    glyph: '🏺',
    subGlyph: '✨',
    tag: 'MANCALA',
  },
  blackjack: {
    gradient: 'from-[#064E3B] via-[#0F172A] to-[#022C22]',
    accent: '#FDE047',
    glyph: '🂡',
    subGlyph: '21',
    tag: '21',
  },
  hilo: {
    gradient: 'from-[#581C87] via-[#7E22CE] to-[#2E1065]',
    accent: '#38BDF8',
    glyph: '🃏',
    subGlyph: '▲▼',
    tag: 'HI-LO',
  },
  videopoker: {
    gradient: 'from-[#881337] via-[#9F1239] to-[#4C0519]',
    accent: '#FDE047',
    glyph: '♠️',
    subGlyph: '♥️',
    tag: 'POKER',
  },
  baccarat: {
    gradient: 'from-[#0F172A] via-[#311068] to-[#09080D]',
    accent: '#F3CF65',
    glyph: '🎴',
    subGlyph: '9',
    tag: 'BACCARAT',
  },
  highcard: {
    gradient: 'from-[#92400E] via-[#B45309] to-[#451A03]',
    accent: '#FEF08A',
    glyph: '👑',
    subGlyph: '⚔️',
    tag: 'WAR',
  },
  snake: {
    gradient: 'from-[#14532D] via-[#15803D] to-[#052E16]',
    accent: '#86EFAC',
    glyph: '🐍',
    subGlyph: '🪙',
    tag: 'SNAKE',
  },
  brickbreaker: {
    gradient: 'from-[#3B0764] via-[#6D28D9] to-[#1E1B4B]',
    accent: '#22D3EE',
    glyph: '🧱',
    subGlyph: '⚡',
    tag: 'BREAKER',
  },
  flappy: {
    gradient: 'from-[#0369A1] via-[#0284C7] to-[#0C4A6E]',
    accent: '#FDE047',
    glyph: '🦅',
    subGlyph: '☁️',
    tag: 'FLAPPY',
  },
  invaders: {
    gradient: 'from-[#0F172A] via-[#312E81] to-[#020617]',
    accent: '#38BDF8',
    glyph: '🚀',
    subGlyph: '👾',
    tag: 'SPACE',
  },
  whack: {
    gradient: 'from-[#9A3412] via-[#C2410C] to-[#431407]',
    accent: '#FDE047',
    glyph: '🔨',
    subGlyph: '👺',
    tag: 'WHACK',
  },
  reaction: {
    gradient: 'from-[#0891B2] via-[#0E7490] to-[#164E63]',
    accent: '#FDE047',
    glyph: '⚡',
    subGlyph: 'ms',
    tag: 'REFLEX',
  },
  game2048: {
    gradient: 'from-[#B45309] via-[#D97706] to-[#78350F]',
    accent: '#FEF3C7',
    glyph: '2048',
    subGlyph: '✦',
    tag: '2048',
  },
  minesweeper: {
    gradient: 'from-[#1F2937] via-[#374151] to-[#111827]',
    accent: '#FB7185',
    glyph: '💣',
    subGlyph: '🚩',
    tag: 'MINES',
  },
  puzzle15: {
    gradient: 'from-[#4338CA] via-[#3730A3] to-[#1E1B4B]',
    accent: '#FDE047',
    glyph: '🔢',
    subGlyph: '15',
    tag: 'SLIDE',
  },
  memory: {
    gradient: 'from-[#9D174D] via-[#BE185D] to-[#500724]',
    accent: '#FBCFE8',
    glyph: '🔮',
    subGlyph: '✨',
    tag: 'MEMORY',
  },
  lightsout: {
    gradient: 'from-[#311068] via-[#4C1D95] to-[#0F0720]',
    accent: '#FDE047',
    glyph: '💡',
    subGlyph: '✦',
    tag: 'LIGHTS',
  },
  mastermind: {
    gradient: 'from-[#134E4A] via-[#0F766E] to-[#042F2E]',
    accent: '#5EEAD4',
    glyph: '💠',
    subGlyph: '🔐',
    tag: 'CODE',
  },
  simon: {
    gradient: 'from-[#1E293B] via-[#4C1D95] to-[#0F172A]',
    accent: '#38BDF8',
    glyph: '🎵',
    subGlyph: '🌈',
    tag: 'SIMON',
  },
  sudoku: {
    gradient: 'from-[#0F766E] via-[#115E59] to-[#042F2E]',
    accent: '#FDE68A',
    glyph: '⊞',
    subGlyph: '9',
    tag: 'SUDOKU',
  },
  wordle: {
    gradient: 'from-[#15803D] via-[#166534] to-[#052E16]',
    accent: '#FDE047',
    glyph: 'W',
    subGlyph: '★',
    tag: 'WORDLE',
  },
  hangman: {
    gradient: 'from-[#701A75] via-[#86198F] to-[#4A044E]',
    accent: '#F0ABFC',
    glyph: '🔤',
    subGlyph: '?',
    tag: 'WORDS',
  },
  mathblitz: {
    gradient: 'from-[#1D4ED8] via-[#2563EB] to-[#172554]',
    accent: '#FDE047',
    glyph: '∑',
    subGlyph: '±',
    tag: 'MATH',
  },
  trivia: {
    gradient: 'from-[#6D28D9] via-[#7C3AED] to-[#3B0764]',
    accent: '#FDE047',
    glyph: '🏆',
    subGlyph: '?',
    tag: 'TRIVIA',
  },
  rps: {
    gradient: 'from-[#BE123C] via-[#E11D48] to-[#4C0519]',
    accent: '#FDE047',
    glyph: '✊',
    subGlyph: '✌️',
    tag: 'RPS',
  },
};

export interface GameArtworkThumbProps {
  gameId: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  badge?: string | null;
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'w-11 h-11 rounded-xl',
  sm: 'w-14 h-14 rounded-2xl',
  md: 'w-16 h-16 sm:w-20 sm:h-20 rounded-2xl',
  lg: 'w-full aspect-square rounded-2xl',
};

export const GameArtworkThumb: React.FC<GameArtworkThumbProps> = ({
  gameId,
  name,
  size = 'md',
  badge,
  className = '',
}) => {
  const photo = PHOTO_ARTWORK_MAP[gameId];
  const vector = VECTOR_ARTWORK_MAP[gameId] || {
    gradient: 'from-[#311068] via-[#581C87] to-[#140826]',
    accent: '#FDE047',
    glyph: '🎮',
    tag: name.slice(0, 6).toUpperCase(),
  };

  return (
    <div
      className={`relative overflow-hidden border border-[#F3CF65]/40 shadow-[0_6px_18px_rgba(0,0,0,0.45)] shrink-0 bg-[#140928] ${SIZE_CLASSES[size]} ${className}`}
    >
      {photo ? (
        <img
          src={photo}
          alt={name}
          className="w-full h-full object-cover"
          loading="lazy"
        />
      ) : (
        <div className={`w-full h-full bg-gradient-to-br ${vector.gradient} flex flex-col items-center justify-center relative`}>
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.22),transparent_60%)]"
          />
          <span
            className={`relative z-10 font-black leading-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)] ${
              vector.glyph.length > 2
                ? 'text-xs sm:text-sm tracking-tight'
                : size === 'xs'
                  ? 'text-xl'
                  : size === 'sm'
                    ? 'text-2xl'
                    : 'text-3xl'
            }`}
            style={{ color: vector.accent }}
          >
            {vector.glyph}
          </span>
          {vector.subGlyph && size !== 'xs' && (
            <span className="absolute top-1.5 right-1.5 text-[10px] font-black text-white/90 bg-black/35 px-1 rounded">
              {vector.subGlyph}
            </span>
          )}
          <span className="relative z-10 mt-1 text-[8px] sm:text-[9px] font-extrabold tracking-widest text-white/90 uppercase px-1 bg-black/30 rounded">
            {vector.tag}
          </span>
        </div>
      )}

      {/* Subtle Glossy Rim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-white/25"
      />

      {badge && (
        <span className="absolute top-1 left-1 z-20 px-1.5 py-[1px] rounded-md bg-gradient-to-r from-[#EF4444] to-[#F59E0B] text-[8px] font-black text-white uppercase tracking-wider shadow">
          {badge}
        </span>
      )}
    </div>
  );
};
