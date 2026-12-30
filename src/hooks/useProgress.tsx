import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BoosterId, PlayerProgress } from '../types/game';
import {
  ActiveSectorBuffs,
  computeActiveSectorBuffs,
  getRestorationProgress,
  getSectorById,
  getSectorPerk,
  rewardBoostersMap,
  SectorCompletionReward,
  SUPPLY_DROP_INTERVAL_MS,
} from '../data/sectors';
import {
  BOOSTER_COSTS,
  EXTRA_MOVES_COST,
  applyLifeRegeneration,
  createDefaultProgress,
  getNextLifeCountdownSeconds,
  getTodayDateKey,
  loadPlayerProgress,
  resetPlayerProgress,
  savePlayerProgress,
} from '../services/storageService';
import { audioService } from '../services/audioService';

interface ProgressContextValue {
  progress: PlayerProgress;
  loaded: boolean;
  nextLifeSeconds: number;
  canClaimDaily: boolean;
  buffs: ActiveSectorBuffs;
  getBoosterCost: (id: BoosterId) => number;
  getSupplyDropRemainingMs: (sectorId: string) => number;
  claimSupplyDrop: (sectorId: string) => number;
  completeTransit: (
    transitId: string,
    toSectorId: string,
    coinsEarned: number,
    collectedOrb: boolean,
    orbBoosterId: BoosterId,
    replayCoinCap: number,
    fallbackCoins: number,
    skipped: boolean
  ) => { awardedCoins: number; grantedOrb: boolean };
  completeLevel: (levelId: number, stars: number, score: number, coinsEarned: number, bonusCoins: number) => { deltaStars: number; finalCoins: number };
  setActiveSector: (sectorId: string) => void;
  buildModule: (moduleId: string, starCost: number, sectorId?: string) => boolean;
  claimSectorReward: (reward: SectorCompletionReward, sectorId?: string) => boolean;
  consumeLife: () => boolean;
  buyBooster: (id: BoosterId) => boolean;
  useBooster: (id: BoosterId) => boolean;
  spendCoinsForMoves: () => boolean;
  claimDailyReward: () => number;
  updateSettings: (partial: Partial<PlayerProgress['settings']>) => void;
  resetAllProgress: () => Promise<void>;
  totalStars: number;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

export function ProgressProvider({ children }: { children: React.ReactNode }) {
  const [progress, setProgress] = useState<PlayerProgress>(createDefaultProgress());
  const progressRef = useRef<PlayerProgress>(progress);
  const [loaded, setLoaded] = useState(false);
  const [nextLifeSeconds, setNextLifeSeconds] = useState(0);

  const commit = useCallback((next: PlayerProgress) => {
    progressRef.current = next;
    setProgress(next);
    savePlayerProgress(next);
  }, []);

  useEffect(() => {
    (async () => {
      await audioService.init();
      const data = await loadPlayerProgress();
      progressRef.current = data;
      setProgress(data);
      audioService.applySettings(data.settings);
      setLoaded(true);
    })();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      const prev = progressRef.current;
      const updated = applyLifeRegeneration(prev);
      if (updated !== prev) {
        commit(updated);
      }
      setNextLifeSeconds(getNextLifeCountdownSeconds(updated));
    }, 1000);
    return () => clearInterval(timer);
  }, [commit]);

  const buffs = useMemo(
    () => computeActiveSectorBuffs(progress.builtModuleIdsBySector),
    [progress.builtModuleIdsBySector]
  );

  const getBoosterCost = useCallback(
    (id: BoosterId): number => {
      const base = BOOSTER_COSTS[id];
      const disc = computeActiveSectorBuffs(progressRef.current.builtModuleIdsBySector).boosterDiscountMult;
      return Math.max(20, Math.round((base * disc) / 5) * 5);
    },
    []
  );

  const getSupplyDropRemainingMs = useCallback((sectorId: string): number => {
    const p = progressRef.current;
    const sec = getSectorById(sectorId);
    const built = p.builtModuleIdsBySector[sectorId] ?? [];
    if (!getRestorationProgress(sec, built).complete) return Infinity;
    const last = p.lastSupplyClaimBySector?.[sectorId] ?? 0;
    if (last <= 0) return 0; // Ready immediately after finishing sector!
    return Math.max(0, last + SUPPLY_DROP_INTERVAL_MS - Date.now());
  }, []);

  const claimSupplyDrop = useCallback(
    (sectorId: string): number => {
      const prev = progressRef.current;
      const sec = getSectorById(sectorId);
      const built = prev.builtModuleIdsBySector[sectorId] ?? [];
      if (!getRestorationProgress(sec, built).complete) return 0;
      const last = prev.lastSupplyClaimBySector?.[sectorId] ?? 0;
      const now = Date.now();
      if (last > 0 && now - last < SUPPLY_DROP_INTERVAL_MS) return 0;
      const amount = getSectorPerk(sectorId).supplyCoins;
      commit({
        ...prev,
        coins: prev.coins + amount,
        lastSupplyClaimBySector: {
          ...(prev.lastSupplyClaimBySector ?? {}),
          [sectorId]: now,
        },
      });
      return amount;
    },
    [commit]
  );

  const completeTransit = useCallback(
    (
      transitId: string,
      toSectorId: string,
      coinsEarned: number,
      collectedOrb: boolean,
      orbBoosterId: BoosterId,
      replayCoinCap: number,
      fallbackCoins: number,
      skipped: boolean
    ): { awardedCoins: number; grantedOrb: boolean } => {
      const prev = progressRef.current;
      const isReplay = Boolean(prev.completedTransits?.[transitId]);
      const baseCoins = skipped ? Math.max(fallbackCoins, coinsEarned) : coinsEarned;
      const awardedCoins = isReplay ? Math.min(replayCoinCap, baseCoins) : baseCoins;
      const grantedOrb = !isReplay && collectedOrb;
      commit({
        ...prev,
        coins: prev.coins + awardedCoins,
        activeSectorId: toSectorId,
        completedTransits: {
          ...(prev.completedTransits ?? {}),
          [transitId]: true,
        },
        boosters: grantedOrb
          ? {
              ...prev.boosters,
              [orbBoosterId]: prev.boosters[orbBoosterId] + 1,
            }
          : prev.boosters,
      });
      return { awardedCoins, grantedOrb };
    },
    [commit]
  );

  const completeLevel = useCallback(
    (
      levelId: number,
      stars: number,
      score: number,
      coinsEarned: number,
      bonusCoins: number
    ): { deltaStars: number; finalCoins: number } => {
      const prev = progressRef.current;
      const existing = prev.completedLevels[levelId];
      const prevBest = existing?.stars ?? 0;
      const deltaStars = Math.max(0, stars - prevBest);
      const activeBuffs = computeActiveSectorBuffs(prev.builtModuleIdsBySector);
      const finalCoins = Math.round(coinsEarned * activeBuffs.coinMult);
      commit({
        ...prev,
        coins: prev.coins + finalCoins + bonusCoins,
        availableStars: prev.availableStars + deltaStars,
        unlockedLevel:
          levelId <= 120
            ? Math.max(prev.unlockedLevel, Math.min(120, levelId + 1))
            : prev.unlockedLevel,
        completedLevels: {
          ...prev.completedLevels,
          [levelId]: {
            stars: Math.max(prevBest, stars),
            bestScore: Math.max(existing?.bestScore ?? 0, score),
          },
        },
      });
      return { deltaStars, finalCoins };
    },
    [commit]
  );

  const setActiveSector = useCallback(
    (sectorId: string) => {
      const prev = progressRef.current;
      if (prev.activeSectorId === sectorId) return;
      commit({ ...prev, activeSectorId: sectorId });
    },
    [commit]
  );

  const buildModule = useCallback(
    (moduleId: string, starCost: number, sectorId?: string): boolean => {
      const prev = progressRef.current;
      const targetSector = sectorId ?? prev.activeSectorId ?? 'solar_galaxy';
      const currentBuilt = prev.builtModuleIdsBySector[targetSector] ?? [];
      if (currentBuilt.includes(moduleId)) return false;
      if (prev.availableStars < starCost) return false;
      const nextBuilt = [...currentBuilt, moduleId];
      const nextBySector = { ...prev.builtModuleIdsBySector, [targetSector]: nextBuilt };
      const nextBuffs = computeActiveSectorBuffs(nextBySector);
      const upgradedMax = nextBuffs.maxLives > prev.maxLives;
      commit({
        ...prev,
        availableStars: prev.availableStars - starCost,
        maxLives: nextBuffs.maxLives,
        lives: upgradedMax ? Math.min(nextBuffs.maxLives, prev.lives + 1) : prev.lives,
        builtModuleIdsBySector: nextBySector,
        builtModuleIds: targetSector === 'solar_galaxy' ? nextBuilt : prev.builtModuleIds,
      });
      return true;
    },
    [commit]
  );

  const claimSectorReward = useCallback(
    (reward: SectorCompletionReward, sectorId?: string): boolean => {
      const prev = progressRef.current;
      const targetSector = sectorId ?? prev.activeSectorId ?? 'solar_galaxy';
      if (prev.sectorRewardsClaimed[targetSector]) return false;
      const boostAdd = rewardBoostersMap(reward);
      const nextClaimed = { ...prev.sectorRewardsClaimed, [targetSector]: true };
      commit({
        ...prev,
        sectorRewardsClaimed: nextClaimed,
        sectorRewardClaimed: Boolean(nextClaimed.solar_galaxy),
        coins: prev.coins + reward.coins,
        boosters: {
          ion_hammer: prev.boosters.ion_hammer + (boostAdd.ion_hammer ?? 0),
          row_rocket: prev.boosters.row_rocket + (boostAdd.row_rocket ?? 0),
          warp_shuffle: prev.boosters.warp_shuffle + (boostAdd.warp_shuffle ?? 0),
        },
      });
      return true;
    },
    [commit]
  );

  const consumeLife = useCallback((): boolean => {
    const prev = progressRef.current;
    if (prev.lives <= 0) return false;
    commit({
      ...prev,
      lives: prev.lives - 1,
      lastLifeRegenAt: prev.lives === prev.maxLives ? Date.now() : prev.lastLifeRegenAt,
    });
    return true;
  }, [commit]);

  const useBooster = useCallback(
    (id: BoosterId): boolean => {
      const prev = progressRef.current;
      if (prev.boosters[id] <= 0) return false;
      commit({
        ...prev,
        boosters: {
          ...prev.boosters,
          [id]: prev.boosters[id] - 1,
        },
      });
      return true;
    },
    [commit]
  );

  const buyBooster = useCallback(
    (id: BoosterId): boolean => {
      const prev = progressRef.current;
      const cost = getBoosterCost(id);
      if (prev.coins < cost) return false;
      commit({
        ...prev,
        coins: prev.coins - cost,
        boosters: {
          ...prev.boosters,
          [id]: prev.boosters[id] + 1,
        },
      });
      return true;
    },
    [commit, getBoosterCost]
  );

  const spendCoinsForMoves = useCallback((): boolean => {
    const prev = progressRef.current;
    if (prev.coins < EXTRA_MOVES_COST) return false;
    commit({ ...prev, coins: prev.coins - EXTRA_MOVES_COST });
    return true;
  }, [commit]);

  const canClaimDaily = progress.lastDailyRewardDate !== getTodayDateKey();

  const claimDailyReward = useCallback((): number => {
    const prev = progressRef.current;
    const today = getTodayDateKey();
    if (prev.lastDailyRewardDate === today) return 0;
    const streak = Math.min(7, prev.dailyStreak + 1);
    const reward = 100 + streak * 25;
    commit({
      ...prev,
      coins: prev.coins + reward,
      dailyStreak: streak,
      lastDailyRewardDate: today,
    });
    return reward;
  }, [commit]);

  const updateSettings = useCallback(
    (partial: Partial<PlayerProgress['settings']>) => {
      const prev = progressRef.current;
      const nextSettings = { ...prev.settings, ...partial };
      audioService.applySettings(nextSettings);
      commit({ ...prev, settings: nextSettings });
    },
    [commit]
  );

  const resetAllProgress = useCallback(async () => {
    const fresh = await resetPlayerProgress();
    progressRef.current = fresh;
    setProgress(fresh);
    audioService.applySettings(fresh.settings);
  }, []);

  const totalStars = Object.values(progress.completedLevels).reduce((sum, entry) => sum + entry.stars, 0);

  return (
    <ProgressContext.Provider
      value={{
        progress,
        loaded,
        nextLifeSeconds,
        canClaimDaily,
        buffs,
        getBoosterCost,
        getSupplyDropRemainingMs,
        claimSupplyDrop,
        completeTransit,
        completeLevel,
        setActiveSector,
        buildModule,
        claimSectorReward,
        consumeLife,
        buyBooster,
        useBooster,
        spendCoinsForMoves,
        claimDailyReward,
        updateSettings,
        resetAllProgress,
        totalStars,
      }}
    >
      {children}
    </ProgressContext.Provider>
  );
}

export function useProgress(): ProgressContextValue {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress must be used inside ProgressProvider');
  return ctx;
}
