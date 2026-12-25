import React, { useEffect, useState } from 'react';
import { playMoveSfx, playToneSfx, playWinSfx } from '../../services/sfx';
import type { SoloGameProps } from './gameShared';

/* ============================================================================
   26. WORDLE ROYAL (5-LETTER WORD)
   ============================================================================ */
const VALID_WORDS = ['CROWN', 'ROYAL', 'JEWEL', 'NOBLE', 'PEARL', 'GLORY', 'CHESS', 'LUCKY', 'MAGIC', 'PRIZE', 'QUEEN', 'SUITE', 'MUSIC', 'CHARM', 'VOICE', 'DANCE'];

export const WordleRoyalGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [target, setTarget] = useState(() => VALID_WORDS[Math.floor(Math.random() * VALID_WORDS.length)]);
  const [guesses, setGuesses] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (status !== 'playing') return;
    const word = input.trim().toUpperCase().replace(/[^A-Z]/g, '');
    if (word.length !== 5) return;
    playMoveSfx();
    const next = [...guesses, word];
    setGuesses(next);
    setInput('');
    if (word === target) {
      setStatus('won');
      playWinSfx();
      onComplete({ won: true, summary: `Solved Wordle Royal (${target}) in ${next.length} tries!` });
    } else if (next.length >= 6) {
      setStatus('lost');
      onComplete({ won: false, summary: `Wordle Royal word was ${target}.` });
    }
  };

  const reset = () => {
    setTarget(VALID_WORDS[Math.floor(Math.random() * VALID_WORDS.length)]);
    setGuesses([]);
    setInput('');
    setStatus('playing');
  };

  return (
    <div className="space-y-4 max-w-xs mx-auto text-center">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#F3CF65] font-bold">
          {status === 'won' ? 'Word Solved!' : status === 'lost' ? `Word: ${target}` : `Guess ${guesses.length + 1}/6`}
        </span>
        <button type="button" onClick={reset} className="min-h-[36px] px-3 rounded-xl bg-white/5 text-[#D4AF37]">
          New Word
        </button>
      </div>

      <div className="space-y-1.5">
        {Array.from({ length: 6 }, (_, r) => {
          const w = guesses[r] || '';
          return (
            <div key={r} className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 5 }, (_, c) => {
                const ch = w[c] || '';
                let bg = 'bg-[#120E1D] border-white/10 text-white';
                if (ch) {
                  if (target[c] === ch) bg = 'bg-emerald-600 border-emerald-400 text-white';
                  else if (target.includes(ch)) bg = 'bg-[#D4AF37] border-[#F3CF65] text-[#09080D]';
                  else bg = 'bg-[#211B33] border-white/10 text-[#9C92B6]';
                }
                return (
                  <div key={c} className={`aspect-square rounded-lg border font-bold text-lg flex items-center justify-center ${bg}`}>
                    {ch}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      <form onSubmit={submit} className="flex gap-2">
        <input
          type="text"
          maxLength={5}
          value={input}
          disabled={status !== 'playing'}
          onChange={(e) => setInput(e.target.value.toUpperCase())}
          placeholder="5-letter word"
          className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#09080D] border border-[#7C3AED]/40 text-sm text-white text-center tracking-widest uppercase"
        />
        <button
          type="submit"
          disabled={status !== 'playing' || input.trim().length !== 5}
          className="min-h-[44px] px-4 rounded-xl bg-[#D4AF37] text-[#09080D] font-bold text-xs disabled:opacity-40"
        >
          Guess
        </button>
      </form>
    </div>
  );
};

/* ============================================================================
   27. COURT HANGMAN
   ============================================================================ */
const HANGMAN_WORDS = ['EMPEROR', 'SAPPHIRE', 'DIAMOND', 'LOUNGE', 'FALCON', 'MELODY', 'PALACE', 'VICTORY', 'IMPERIAL', 'TREASURE'];
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export const HangmanGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [word, setWord] = useState(() => HANGMAN_WORDS[Math.floor(Math.random() * HANGMAN_WORDS.length)]);
  const [picked, setPicked] = useState<string[]>([]);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  const mistakes = picked.filter((l) => !word.includes(l)).length;

  const pickLetter = (letter: string) => {
    if (status !== 'playing' || picked.includes(letter)) return;
    playMoveSfx();
    const next = [...picked, letter];
    setPicked(next);

    const nextMistakes = next.filter((l) => !word.includes(l)).length;
    const allFound = word.split('').every((ch) => next.includes(ch));
    if (allFound) {
      setStatus('won');
      playWinSfx();
      onComplete({ won: true, summary: `Solved Hangman word ${word}!` });
    } else if (nextMistakes >= 6) {
      setStatus('lost');
      onComplete({ won: false, summary: `Hangman word was ${word}.` });
    }
  };

  return (
    <div className="space-y-4 max-w-md mx-auto text-center">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#F3CF65] font-mono-num font-bold">Mistakes: {mistakes}/6</span>
        <button
          type="button"
          onClick={() => {
            setWord(HANGMAN_WORDS[Math.floor(Math.random() * HANGMAN_WORDS.length)]);
            setPicked([]);
            setStatus('playing');
          }}
          className="min-h-[36px] px-3 rounded-xl bg-white/5 text-[#D4AF37]"
        >
          New Word
        </button>
      </div>

      <div className="py-5 px-3 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/30 font-display text-2xl tracking-[0.25em] text-[#F3CF65]">
        {word.split('').map((ch) => (picked.includes(ch) || status === 'lost' ? ch : '_')).join(' ')}
      </div>

      {status !== 'playing' && (
        <div className="text-sm font-bold text-white">
          {status === 'won' ? 'Victory! Word solved!' : `Out of lives! Word was ${word}.`}
        </div>
      )}

      <div className="flex flex-wrap justify-center gap-1.5">
        {ALPHABET.map((l) => {
          const used = picked.includes(l);
          const good = used && word.includes(l);
          return (
            <button
              key={l}
              type="button"
              disabled={used || status !== 'playing'}
              onClick={() => pickLetter(l)}
              className={`w-9 h-10 rounded-lg text-xs font-bold border ${
                good
                  ? 'bg-emerald-600 border-emerald-400 text-white'
                  : used
                  ? 'bg-[#1A132B] border-white/5 text-[#685F80]'
                  : 'bg-[#141021] border-white/10 text-white hover:border-[#D4AF37]'
              }`}
            >
              {l}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
   28. TREASURY MATH BLITZ
   ============================================================================ */
function makeMathQ() {
  const a = 4 + Math.floor(Math.random() * 18);
  const b = 3 + Math.floor(Math.random() * 14);
  const ops = ['+', '-', '×'] as const;
  const op = ops[Math.floor(Math.random() * ops.length)];
  const ans = op === '+' ? a + b : op === '-' ? a - b : a * b;
  const choices = new Set<number>([ans]);
  while (choices.size < 4) {
    choices.add(ans + Math.floor(Math.random() * 11) - 5);
  }
  return { prompt: `${a} ${op} ${b}`, ans, choices: Array.from(choices).sort(() => Math.random() - 0.5) };
}

export const MathBlitzGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [running, setRunning] = useState(true);
  const [q, setQ] = useState(makeMathQ);
  const [correct, setCorrect] = useState(0);
  const [timeLeft, setTimeLeft] = useState(40);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => {
      setTimeLeft((sec) => {
        if (sec <= 1) {
          setRunning(false);
          setDone(true);
          return 0;
        }
        return sec - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (done) {
      const won = correct >= 8;
      if (won) playWinSfx();
      onComplete({ won, summary: `Math Blitz solved ${correct} questions.` });
    }
  }, [done]);

  const answer = (val: number) => {
    if (!running) return;
    if (val === q.ans) {
      playMoveSfx();
      const nextCorrect = correct + 1;
      setCorrect(nextCorrect);
      if (nextCorrect >= 10) {
        setRunning(false);
        setDone(true);
        return;
      }
    } else {
      playToneSfx(180, 0.1);
    }
    setQ(makeMathQ());
  };

  return (
    <div className="space-y-4 max-w-sm mx-auto text-center">
      <div className="flex items-center justify-between text-xs font-mono-num">
        <span className="text-[#F3CF65] font-bold">Solved: {correct} / 10 (8+ wins)</span>
        <span className="text-[#C4B5FD]">{timeLeft}s</span>
      </div>

      <div className="p-6 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/30 space-y-4">
        <div className="font-display text-3xl font-bold text-white">{running ? q.prompt : done ? `Score: ${correct}` : 'Ready?'}</div>
        {running ? (
          <div className="grid grid-cols-2 gap-2.5">
            {q.choices.map((c, i) => (
              <button
                key={i}
                type="button"
                onClick={() => answer(c)}
                className="min-h-[48px] rounded-xl bg-[#1A132B] hover:bg-[#D4AF37] hover:text-[#09080D] border border-[#7C3AED]/40 font-mono-num text-lg font-bold text-white transition-colors"
              >
                {c}
              </button>
            ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setCorrect(0);
              setTimeLeft(40);
              setDone(false);
              setQ(makeMathQ());
              setRunning(true);
            }}
            className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] text-[#09080D] font-bold text-sm"
          >
            Start 40s Math Blitz
          </button>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
   29. ROYAL TRIVIA CROWN
   ============================================================================ */
const TRIVIA_QUESTIONS = [
  { q: 'Which gemstone is traditionally deep royal purple?', opts: ['Emerald', 'Amethyst', 'Topaz', 'Ruby'], a: 1 },
  { q: 'In Chess, which piece moves exclusively diagonally?', opts: ['Rook', 'Knight', 'Bishop', 'Queen'], a: 2 },
  { q: 'How many cards are in a standard poker deck (without jokers)?', opts: ['48', '50', '52', '54'], a: 2 },
  { q: 'Which planet has the most prominent ring system?', opts: ['Mars', 'Saturn', 'Venus', 'Mercury'], a: 1 },
  { q: 'What is the highest single-hand value in Blackjack before busting?', opts: ['20', '21', '22', '19'], a: 1 },
  { q: 'Which musical interval spans 8 scale degrees?', opts: ['Fifth', 'Fourth', 'Octave', 'Third'], a: 2 },
  { q: 'In Ludo, rolling what number traditionally grants a bonus roll?', opts: ['3', '4', '5', '6'], a: 3 },
  { q: 'What is the chemical symbol for Gold?', opts: ['Ag', 'Au', 'Fe', 'Cu'], a: 1 },
];

export const TriviaCrownGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);

  const pick = (optIdx: number) => {
    if (done) return;
    const isRight = optIdx === TRIVIA_QUESTIONS[idx].a;
    const nextScore = isRight ? score + 1 : score;
    if (isRight) playMoveSfx();
    else playToneSfx(180, 0.1);
    setScore(nextScore);

    if (idx + 1 >= TRIVIA_QUESTIONS.length) {
      setDone(true);
      const won = nextScore >= 5;
      if (won) playWinSfx();
      onComplete({ won, summary: `Trivia Crown scored ${nextScore}/${TRIVIA_QUESTIONS.length}.` });
    } else {
      setIdx(idx + 1);
    }
  };

  return (
    <div className="space-y-4 max-w-md mx-auto">
      <div className="flex items-center justify-between text-xs font-mono-num">
        <span className="text-[#F3CF65] font-bold">
          Question {Math.min(idx + 1, TRIVIA_QUESTIONS.length)}/{TRIVIA_QUESTIONS.length}
        </span>
        <span className="text-[#C4B5FD]">Correct: {score} (5+ wins)</span>
      </div>

      {done ? (
        <div className="p-6 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/30 text-center space-y-3">
          <div className="font-display text-2xl font-bold text-[#F3CF65]">
            {score}/{TRIVIA_QUESTIONS.length} Correct
          </div>
          <button
            type="button"
            onClick={() => { setIdx(0); setScore(0); setDone(false); }}
            className="min-h-[44px] px-6 rounded-xl bg-[#D4AF37] text-[#09080D] font-bold text-sm"
          >
            Play Again
          </button>
        </div>
      ) : (
        <div className="p-5 rounded-2xl bg-[#0D0A16] border border-[#D4AF37]/30 space-y-3">
          <p className="text-sm font-semibold text-white">{TRIVIA_QUESTIONS[idx].q}</p>
          <div className="grid grid-cols-1 gap-2">
            {TRIVIA_QUESTIONS[idx].opts.map((opt, i) => (
              <button
                key={i}
                type="button"
                onClick={() => pick(i)}
                className="min-h-[44px] px-4 rounded-xl bg-[#161224] hover:bg-[#7C3AED] border border-white/10 text-left text-xs font-semibold text-white transition-colors"
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   30. ROCK PAPER SCISSORS (BEST OF 5)
   ============================================================================ */
const RPS_CHOICES = [
  { id: 'rock', label: 'Rock', emoji: '🪨' },
  { id: 'paper', label: 'Paper', emoji: '📜' },
  { id: 'scissors', label: 'Scissors', emoji: '✂️' },
] as const;

export const RockPaperScissorsGame: React.FC<SoloGameProps> = ({ onComplete }) => {
  const [pWins, setPWins] = useState(0);
  const [aiWins, setAiWins] = useState(0);
  const [lastRound, setLastRound] = useState('First to 3 round wins takes the purse!');
  const [finished, setFinished] = useState(false);

  const throwHand = (choice: 'rock' | 'paper' | 'scissors') => {
    if (finished) return;
    playMoveSfx();
    const ai = RPS_CHOICES[Math.floor(Math.random() * 3)].id;
    let nextP = pWins;
    let nextA = aiWins;
    if (choice === ai) {
      setLastRound(`Tie (${choice} vs ${ai})!`);
    } else if (
      (choice === 'rock' && ai === 'scissors') ||
      (choice === 'paper' && ai === 'rock') ||
      (choice === 'scissors' && ai === 'paper')
    ) {
      nextP++;
      setPWins(nextP);
      setLastRound(`You won round: ${choice} beats ${ai}!`);
    } else {
      nextA++;
      setAiWins(nextA);
      setLastRound(`Challenger won round: ${ai} beats ${choice}.`);
    }

    if (nextP >= 3 || nextA >= 3) {
      setFinished(true);
      const won = nextP >= 3;
      if (won) playWinSfx();
      onComplete({ won, summary: `Rock Paper Scissors ${nextP}-${nextA}` });
    }
  };

  return (
    <div className="space-y-4 max-w-sm mx-auto text-center">
      <div className="flex justify-center gap-6 font-mono-num text-sm">
        <span className="text-[#F3CF65] font-bold">You: {pWins}</span>
        <span className="text-[#C4B5FD] font-bold">Challenger: {aiWins}</span>
      </div>
      <div className="text-xs text-[#E6DFF5]">{lastRound}</div>

      {finished ? (
        <button
          type="button"
          onClick={() => { setPWins(0); setAiWins(0); setFinished(false); setLastRound('First to 3 wins!'); }}
          className="min-h-[44px] px-6 rounded-xl bg-[#D4AF37] text-[#09080D] font-bold text-sm"
        >
          Rematch
        </button>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          {RPS_CHOICES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => throwHand(c.id)}
              className="min-h-[84px] p-3 rounded-2xl bg-[#161224] hover:bg-[#7C3AED]/40 border border-[#D4AF37]/30 flex flex-col items-center justify-center gap-1"
            >
              <span className="text-2xl">{c.emoji}</span>
              <span className="text-xs font-semibold text-white">{c.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
