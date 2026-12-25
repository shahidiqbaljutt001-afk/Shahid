export type LevelSystemType = 'id' | 'gift' | 'game';

export const MAX_LEVEL = 100;
export const COMBO_MILESTONES = [2, 5, 10, 20, 50] as const;

export interface ProgressionSettings {
  // User ID Level (1-100)
  idBaseXp: number;
  idGrowthPerLevel: number;
  idDailyBonusXp: number;
  idChatXp: number;
  idChatCooldownSec: number;
  idGiftSentXpPct: number;
  idGamePlayXp: number;
  idGameWinXp: number;

  // Gifting Level (1-100)
  giftBaseXp: number;
  giftGrowthPerLevel: number;
  giftXpPerCoin: number;
  cpGiftMultiplier: number;
  luckyGiftMultiplier: number;
  comboBonusXpPct: number;
  comboBonusThreshold: number;

  // Game Level (1-100)
  gameBaseXp: number;
  gameGrowthPerLevel: number;
  gamePlayXp: number;
  gameWinXp: number;
  gameWinCoinXpPct: number;
  gameMaxBonusXp: number;

  // Combo Gift Settings
  comboEnabled: boolean;
  comboWindowMs: number;
  comboMaxBurst: number;
  comboMilestones: number[];
}

export const DEFAULT_PROGRESSION_SETTINGS: ProgressionSettings = {
  idBaseXp: 200,
  idGrowthPerLevel: 60,
  idDailyBonusXp: 50,
  idChatXp: 5,
  idChatCooldownSec: 30,
  idGiftSentXpPct: 10,
  idGamePlayXp: 8,
  idGameWinXp: 20,

  giftBaseXp: 250,
  giftGrowthPerLevel: 90,
  giftXpPerCoin: 1,
  cpGiftMultiplier: 1.5,
  luckyGiftMultiplier: 1.2,
  comboBonusXpPct: 10,
  comboBonusThreshold: 5,

  gameBaseXp: 150,
  gameGrowthPerLevel: 55,
  gamePlayXp: 15,
  gameWinXp: 45,
  gameWinCoinXpPct: 0.1,
  gameMaxBonusXp: 250,

  comboEnabled: true,
  comboWindowMs: 3800,
  comboMaxBurst: 99,
  comboMilestones: [2, 5, 10, 20, 50],
};

function clampNum(value: unknown, fallback: number, min: number, max: number, integer = false): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const clamped = Math.min(max, Math.max(min, n));
  return integer ? Math.round(clamped) : Math.round(clamped * 100) / 100;
}

export function sanitizeProgressionSettings(raw: unknown): ProgressionSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_PROGRESSION_SETTINGS;
  const rawMilestones = Array.isArray(obj.comboMilestones) ? obj.comboMilestones : d.comboMilestones;
  const milestones = Array.from(
    new Set(
      rawMilestones
        .map((m) => (typeof m === 'number' && Number.isFinite(m) ? Math.round(m) : 0))
        .filter((m) => m >= 2 && m <= 500)
    )
  )
    .sort((a, b) => a - b)
    .slice(0, 8);

  return {
    idBaseXp: clampNum(obj.idBaseXp, d.idBaseXp, 20, 1_000_000, true),
    idGrowthPerLevel: clampNum(obj.idGrowthPerLevel, d.idGrowthPerLevel, 0, 500_000, true),
    idDailyBonusXp: clampNum(obj.idDailyBonusXp, d.idDailyBonusXp, 0, 100_000, true),
    idChatXp: clampNum(obj.idChatXp, d.idChatXp, 0, 10_000, true),
    idChatCooldownSec: clampNum(obj.idChatCooldownSec, d.idChatCooldownSec, 5, 600, true),
    idGiftSentXpPct: clampNum(obj.idGiftSentXpPct, d.idGiftSentXpPct, 0, 500, false),
    idGamePlayXp: clampNum(obj.idGamePlayXp, d.idGamePlayXp, 0, 50_000, true),
    idGameWinXp: clampNum(obj.idGameWinXp, d.idGameWinXp, 0, 100_000, true),

    giftBaseXp: clampNum(obj.giftBaseXp, d.giftBaseXp, 20, 5_000_000, true),
    giftGrowthPerLevel: clampNum(obj.giftGrowthPerLevel, d.giftGrowthPerLevel, 0, 2_000_000, true),
    giftXpPerCoin: clampNum(obj.giftXpPerCoin, d.giftXpPerCoin, 0.01, 100, false),
    cpGiftMultiplier: clampNum(obj.cpGiftMultiplier, d.cpGiftMultiplier, 1, 10, false),
    luckyGiftMultiplier: clampNum(obj.luckyGiftMultiplier, d.luckyGiftMultiplier, 1, 10, false),
    comboBonusXpPct: clampNum(obj.comboBonusXpPct, d.comboBonusXpPct, 0, 200, false),
    comboBonusThreshold: clampNum(obj.comboBonusThreshold, d.comboBonusThreshold, 2, 100, true),

    gameBaseXp: clampNum(obj.gameBaseXp, d.gameBaseXp, 20, 1_000_000, true),
    gameGrowthPerLevel: clampNum(obj.gameGrowthPerLevel, d.gameGrowthPerLevel, 0, 500_000, true),
    gamePlayXp: clampNum(obj.gamePlayXp, d.gamePlayXp, 0, 50_000, true),
    gameWinXp: clampNum(obj.gameWinXp, d.gameWinXp, 0, 100_000, true),
    gameWinCoinXpPct: clampNum(obj.gameWinCoinXpPct, d.gameWinCoinXpPct, 0, 100, false),
    gameMaxBonusXp: clampNum(obj.gameMaxBonusXp, d.gameMaxBonusXp, 0, 100_000, true),

    comboEnabled: typeof obj.comboEnabled === 'boolean' ? obj.comboEnabled : d.comboEnabled,
    comboWindowMs: clampNum(obj.comboWindowMs, d.comboWindowMs, 1500, 12000, true),
    comboMaxBurst: clampNum(obj.comboMaxBurst, d.comboMaxBurst, 2, 999, true),
    comboMilestones: milestones.length > 0 ? milestones : [...d.comboMilestones],
  };
}

export interface LevelProgress {
  system: LevelSystemType;
  level: number;
  totalXp: number;
  currentLevelMinXp: number;
  nextLevelTotalXp: number;
  xpIntoLevel: number;
  xpRequiredForNext: number;
  xpRemaining: number;
  progressPct: number;
  isMaxLevel: boolean;
  tierTitle: string;
}

/**
 * Total cumulative XP required to REACH a given level (1..100).
 * Level 1 starts at 0 XP.
 * Cost of going from level L -> L+1 is: baseXp + (L - 1) * growthPerLevel
 */
export function xpToReachLevel(level: number, baseXp: number, growthPerLevel: number): number {
  const safeLevel = Math.min(MAX_LEVEL, Math.max(1, Math.floor(level)));
  const steps = safeLevel - 1;
  if (steps <= 0) return 0;
  // Arithmetic series sum: steps * base + growth * steps * (steps - 1) / 2
  return Math.round(steps * baseXp + (growthPerLevel * steps * (steps - 1)) / 2);
}

export function getLevelTierTitle(system: LevelSystemType, level: number): string {
  if (system === 'id') {
    if (level >= 90) return 'Imperial Sovereign';
    if (level >= 70) return 'Royal Emperor';
    if (level >= 50) return 'Grand Duke';
    if (level >= 30) return 'Noble Elite';
    if (level >= 15) return 'Rising Star';
    return 'Royal Member';
  }
  if (system === 'gift') {
    if (level >= 90) return 'Diamond Patron';
    if (level >= 70) return 'Mythic Benefactor';
    if (level >= 50) return 'Crown Gifter';
    if (level >= 30) return 'Gold Supporter';
    if (level >= 15) return 'Rose Sender';
    return 'Kind Heart';
  }
  if (level >= 90) return 'Arena Legend';
  if (level >= 70) return 'Grandmaster';
  if (level >= 50) return 'High Roller';
  if (level >= 30) return 'Pro Challenger';
  if (level >= 15) return 'Skilled Player';
  return 'Rookie Player';
}

export function computeLevelProgress(
  system: LevelSystemType,
  rawXp: number,
  settings: ProgressionSettings = DEFAULT_PROGRESSION_SETTINGS
): LevelProgress {
  const totalXp = Math.max(0, Math.floor(Number.isFinite(rawXp) ? rawXp : 0));
  const baseXp =
    system === 'id'
      ? settings.idBaseXp
      : system === 'gift'
        ? settings.giftBaseXp
        : settings.gameBaseXp;
  const growth =
    system === 'id'
      ? settings.idGrowthPerLevel
      : system === 'gift'
        ? settings.giftGrowthPerLevel
        : settings.gameGrowthPerLevel;

  // Binary search level in [1, MAX_LEVEL] for O(log 100) precision
  let low = 1;
  let high = MAX_LEVEL;
  let level = 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (xpToReachLevel(mid, baseXp, growth) <= totalXp) {
      level = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  const isMaxLevel = level >= MAX_LEVEL;
  const currentLevelMinXp = xpToReachLevel(level, baseXp, growth);
  const nextLevelTotalXp = isMaxLevel
    ? currentLevelMinXp
    : xpToReachLevel(level + 1, baseXp, growth);
  const xpRequiredForNext = isMaxLevel ? 0 : Math.max(1, nextLevelTotalXp - currentLevelMinXp);
  const xpIntoLevel = isMaxLevel ? 0 : Math.max(0, totalXp - currentLevelMinXp);
  const xpRemaining = isMaxLevel ? 0 : Math.max(0, nextLevelTotalXp - totalXp);
  const progressPct = isMaxLevel
    ? 100
    : Math.min(100, Math.max(0, Math.round((xpIntoLevel / xpRequiredForNext) * 100)));

  return {
    system,
    level,
    totalXp,
    currentLevelMinXp,
    nextLevelTotalXp,
    xpIntoLevel,
    xpRequiredForNext,
    xpRemaining,
    progressPct,
    isMaxLevel,
    tierTitle: getLevelTierTitle(system, level),
  };
}

export function getComboMilestoneHit(count: number, milestones: number[] = [...COMBO_MILESTONES]): number | null {
  let hit: number | null = null;
  for (const m of milestones) {
    if (count === m) {
      hit = m;
      break;
    }
  }
  return hit;
}

export function getHighestComboMilestone(count: number, milestones: number[] = [...COMBO_MILESTONES]): number | null {
  let highest: number | null = null;
  for (const m of milestones) {
    if (count >= m) highest = m;
  }
  return highest;
}
