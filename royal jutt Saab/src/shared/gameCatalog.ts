export type GameCategory =
  | 'HD Arena'
  | 'Arcade';

export interface GameCatalogItem {
  id: string;
  name: string;
  category: GameCategory;
  rewardCoins: number;
  wagerOptions?: number[];
  description: string;
  playersLabel: string;
  isRoomMultiplayer?: boolean;
  supportsAiAndOnline?: boolean;
  isFlagshipHd?: boolean;
}

export const GAME_CATALOG: GameCatalogItem[] = [
  {
    id: 'teenpatti',
    name: 'TEEN PATTI',
    category: 'HD Arena',
    rewardCoins: 15000000,
    wagerOptions: [3000, 30000, 300000, 3000000, 6000000, 15000000],
    description: '10-second Wolf, Lion & Dolphin 3-card showdown with animated reveals and 2.9× payout.',
    playersLabel: '10s Round · 2.9×',
    isFlagshipHd: true,
  },
  {
    id: 'fruitwheel',
    name: 'LUCK 77',
    category: 'Arcade',
    rewardCoins: 5000000,
    wagerOptions: [10000, 100000, 1000000, 5000000],
    description: '10-second LUCK 77 wheel with Watermelon (2×), Plum (2×), and 77 (8×).',
    playersLabel: '10s Auto · 8×',
  },
  {
    id: 'dragontiger',
    name: 'Dragon Tiger',
    category: 'HD Arena',
    rewardCoins: 45000000,
    wagerOptions: [50000, 300000, 900000, 3000000, 15000000],
    description: '10-second animated Dragon (2×), Tie (45×) & Tiger (2×) card duel.',
    playersLabel: '10s Auto · 45×',
    isFlagshipHd: true,
  },
  {
    id: 'bigeater',
    name: 'Big Eater',
    category: 'Arcade',
    rewardCoins: 4500000,
    wagerOptions: [10000, 50000, 100000, 500000],
    description: '10-second gourmet dish picker with 5× veggies and 10×–45× feasts.',
    playersLabel: '10s Auto · 45×',
  },
  {
    id: 'baccarat',
    name: 'Baccarat',
    category: 'HD Arena',
    rewardCoins: 15000000,
    wagerOptions: [30000, 150000, 300000, 1500000],
    description: 'Emerald casino Baccarat table with Player (1:2), Banker (1:1.95), Tie (1:9), Pair (1:6) & Pairs (1:11).',
    playersLabel: '15s Live · 11×',
    isFlagshipHd: true,
  },
  {
    id: 'greedylion',
    name: 'Greedy Lion',
    category: 'HD Arena',
    rewardCoins: 45000000,
    wagerOptions: [30000, 150000, 300000, 1500000],
    description: 'Arabian Ferris wheel picker with Salad & Pizza combos, 5×–45× payouts, 20s betting & Auto Play.',
    playersLabel: '20s Live · 45×',
    isFlagshipHd: true,
  },
];
