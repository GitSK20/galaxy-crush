import AsyncStorage from '@react-native-async-storage/async-storage';
import { BoosterId, PlayerProgress } from '../types/game';

const STORAGE_KEY = 'galaxy_crush_progress_v1';

export const MAX_LIVES = 5;
export const LIFE_REGEN_MS = 15 * 60 * 1000; // 15 minutes per life
export const STARTING_COINS = 500;
export const EXTRA_MOVES_COST = 120;

export const BOOSTER_COSTS: Record<BoosterId, number> = {
  ion_hammer: 100,
  row_rocket: 150,
  warp_shuffle: 80,
};

export function createDefaultProgress(): PlayerProgress {
  return {
    coins: STARTING_COINS,
    lives: MAX_LIVES,
    maxLives: MAX_LIVES,
    lastLifeRegenAt: Date.now(),
    unlockedLevel: 1,
    completedLevels: {},
    availableStars: 0,
    builtModuleIds: [],
    sectorRewardClaimed: false,
    boosters: {
      ion_hammer: 3,
      row_rocket: 2,
      warp_shuffle: 3,
    },
    lastDailyRewardDate: null,
    dailyStreak: 0,
    playerName: 'Commander',
    settings: {
      soundEnabled: true,
      musicEnabled: true,
      vibrationEnabled: true,
      reducedMotion: false,
    },
  };
}

export function applyLifeRegeneration(progress: PlayerProgress, now: number = Date.now()): PlayerProgress {
  if (progress.lives >= progress.maxLives) {
    return { ...progress, lives: progress.maxLives, lastLifeRegenAt: now };
  }
  const elapsed = Math.max(0, now - progress.lastLifeRegenAt);
  const gained = Math.floor(elapsed / LIFE_REGEN_MS);
  if (gained <= 0) return progress;
  const nextLives = Math.min(progress.maxLives, progress.lives + gained);
  const nextTimestamp = nextLives >= progress.maxLives ? now : progress.lastLifeRegenAt + gained * LIFE_REGEN_MS;
  return {
    ...progress,
    lives: nextLives,
    lastLifeRegenAt: nextTimestamp,
  };
}

export function getNextLifeCountdownSeconds(progress: PlayerProgress, now: number = Date.now()): number {
  if (progress.lives >= progress.maxLives) return 0;
  const remainingMs = Math.max(0, LIFE_REGEN_MS - (now - progress.lastLifeRegenAt));
  return Math.ceil(remainingMs / 1000);
}

export function getTodayDateKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function loadPlayerProgress(): Promise<PlayerProgress> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const base = createDefaultProgress();
    const completedLevels = parsed.completedLevels ?? {};
    const earnedFromLevels = Object.values(completedLevels).reduce((s, e) => s + (e?.stars ?? 0), 0);
    const merged: PlayerProgress = {
      ...base,
      ...parsed,
      availableStars:
        typeof parsed.availableStars === 'number' ? parsed.availableStars : earnedFromLevels,
      builtModuleIds: Array.isArray(parsed.builtModuleIds) ? parsed.builtModuleIds : [],
      sectorRewardClaimed: Boolean(parsed.sectorRewardClaimed),
      boosters: { ...base.boosters, ...(parsed.boosters ?? {}) },
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      completedLevels,
    };
    return applyLifeRegeneration(merged);
  } catch {
    return createDefaultProgress();
  }
}

export async function savePlayerProgress(progress: PlayerProgress): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Gracefully ignore storage quota / runtime errors
  }
}

export async function resetPlayerProgress(): Promise<PlayerProgress> {
  const fresh = createDefaultProgress();
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
  } catch {
    // Ignore errors
  }
  return fresh;
}
