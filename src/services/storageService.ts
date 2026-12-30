import AsyncStorage from '@react-native-async-storage/async-storage';
import { BoosterId, PlayerProgress } from '../types/game';
import { computeActiveSectorBuffs } from '../data/sectors';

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
    activeSectorId: 'solar_galaxy',
    builtModuleIds: [],
    builtModuleIdsBySector: {
      solar_galaxy: [],
      event_horizon: [],
      neutron_drift: [],
      cryo_ring: [],
      quantum_rift: [],
      magma_forge: [],
    },
    sectorRewardClaimed: false,
    sectorRewardsClaimed: {
      solar_galaxy: false,
      event_horizon: false,
      neutron_drift: false,
      cryo_ring: false,
      quantum_rift: false,
      magma_forge: false,
    },
    lastSupplyClaimBySector: {},
    completedTransits: {},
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
  const buffs = computeActiveSectorBuffs(progress.builtModuleIdsBySector);
  const maxLives = buffs.maxLives;
  const regenMs = buffs.lifeRegenMs;
  if (progress.lives >= maxLives) {
    if (progress.maxLives === maxLives && progress.lives === maxLives) return progress;
    return { ...progress, lives: Math.min(progress.lives, maxLives), maxLives, lastLifeRegenAt: now };
  }
  const elapsed = Math.max(0, now - progress.lastLifeRegenAt);
  const gained = Math.floor(elapsed / regenMs);
  if (gained <= 0) {
    return progress.maxLives === maxLives ? progress : { ...progress, maxLives };
  }
  const nextLives = Math.min(maxLives, progress.lives + gained);
  const nextTimestamp = nextLives >= maxLives ? now : progress.lastLifeRegenAt + gained * regenMs;
  return {
    ...progress,
    lives: nextLives,
    maxLives,
    lastLifeRegenAt: nextTimestamp,
  };
}

export function getNextLifeCountdownSeconds(progress: PlayerProgress, now: number = Date.now()): number {
  const buffs = computeActiveSectorBuffs(progress.builtModuleIdsBySector);
  if (progress.lives >= buffs.maxLives) return 0;
  const remainingMs = Math.max(0, buffs.lifeRegenMs - (now - progress.lastLifeRegenAt));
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
    const legacyBuilt = Array.isArray(parsed.builtModuleIds) ? parsed.builtModuleIds : [];
    const legacyClaimed = Boolean(parsed.sectorRewardClaimed);
    const s2IdMigration: Record<string, string> = {
      accretion_shield: 'heat_shield',
      gravity_anchor: 'tether_pylon',
      hawking_collector: 'spectrometer',
      lensing_ring: 'lensing_array',
      time_dilation_clock: 'time_vault',
      singularity_core: 'containment_ring',
    };
    const rawS2Built = Array.isArray(parsed.builtModuleIdsBySector?.event_horizon)
      ? parsed.builtModuleIdsBySector.event_horizon
      : [];
    const migratedS2Built = Array.from(new Set(rawS2Built.map((id) => s2IdMigration[id] ?? id)));

    const s3IdMigration: Record<string, string> = {
      flux_boom: 'sensor_lance',
      faraday_west: 'left_coil_wing',
      zenith_array: 'command_tower',
      faraday_east: 'right_coil_wing',
      nadir_anchor: 'stabilizer_pod',
      induction_pod: 'lab_dish_array',
    };
    const rawS3Built = Array.isArray(parsed.builtModuleIdsBySector?.neutron_drift)
      ? parsed.builtModuleIdsBySector.neutron_drift
      : [];
    const migratedS3Built = Array.from(new Set(rawS3Built.map((id) => s3IdMigration[id] ?? id)));

    const builtBySector: Record<string, string[]> = {
      solar_galaxy: legacyBuilt,
      event_horizon: migratedS2Built,
      neutron_drift: migratedS3Built,
      cryo_ring: [],
      quantum_rift: [],
      magma_forge: [],
      ...(parsed.builtModuleIdsBySector ?? {}),
    };
    builtBySector.event_horizon = migratedS2Built;
    builtBySector.neutron_drift = migratedS3Built;
    const rewardsBySector: Record<string, boolean> = {
      solar_galaxy: legacyClaimed,
      event_horizon: false,
      neutron_drift: false,
      cryo_ring: false,
      quantum_rift: false,
      magma_forge: false,
      ...(parsed.sectorRewardsClaimed ?? {}),
    };
    const merged: PlayerProgress = {
      ...base,
      ...parsed,
      availableStars:
        typeof parsed.availableStars === 'number' ? parsed.availableStars : earnedFromLevels,
      activeSectorId:
        typeof parsed.activeSectorId === 'string' ? parsed.activeSectorId : 'solar_galaxy',
      builtModuleIds: builtBySector.solar_galaxy ?? [],
      builtModuleIdsBySector: builtBySector,
      sectorRewardClaimed: Boolean(rewardsBySector.solar_galaxy),
      sectorRewardsClaimed: rewardsBySector,
      lastSupplyClaimBySector: parsed.lastSupplyClaimBySector ?? {},
      completedTransits: parsed.completedTransits ?? {},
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
