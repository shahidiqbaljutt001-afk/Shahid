export interface PlayingCard {
  suit: '♠' | '♥' | '♦' | '♣';
  rank: string;
  value: number; // 2..14 (Ace = 14)
}

export const SUITS: PlayingCard['suit'][] = ['♠', '♥', '♦', '♣'];
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

export function createShuffledDeck(): PlayingCard[] {
  const deck: PlayingCard[] = [];
  for (const suit of SUITS) {
    RANKS.forEach((rank, idx) => {
      deck.push({ suit, rank, value: idx + 2 });
    });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export interface SoloGameProps {
  gameId: string;
  userCoins: number;
  onWager?: (wager: number) => Promise<boolean>;
  onComplete: (result: {
    won: boolean;
    summary: string;
    wager?: number;
    multiplier?: number;
  }) => void;
}
