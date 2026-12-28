import { LevelConfig, SpecialPower } from '../types/game';

export const BASE_POINTS_PER_TILE = 50;
export const SPECIAL_CREATION_BONUS = 140;

export function calculateMatchScore(tileCount: number, comboCount: number, spawnedSpecial: SpecialPower): number {
  const base = tileCount * BASE_POINTS_PER_TILE + (spawnedSpecial !== 'none' ? SPECIAL_CREATION_BONUS : 0);
  const multiplier = 1 + Math.max(0, comboCount - 1) * 0.45;
  return Math.round(base * multiplier);
}

export function calculateSpecialComboScore(comboType: string): number {
  switch (comboType) {
    case 'black_hole_wipe':
      return 2200;
    case 'singularity_storm':
      return 1200;
    case 'mega_supernova':
      return 950;
    case 'plasma_cross':
      return 850;
    case 'cross_rocket':
      return 550;
    case 'black_hole_zap':
      return 680;
    default:
      return 300;
  }
}

export function calculateStars(score: number, level: LevelConfig): number {
  const [s1, s2, s3] = level.starThresholds;
  if (score >= s3) return 3;
  if (score >= s2) return 2;
  if (score >= s1) return 1;
  return 1; // Completing all objectives awards at least 1 star
}

export function getComboLabel(comboCount: number): string | undefined {
  if (comboCount >= 6) return 'HYPERNOVA!';
  if (comboCount === 5) return 'COSMIC!';
  if (comboCount === 4) return 'GALACTIC!';
  if (comboCount === 3) return 'SUPERNOVA!';
  if (comboCount === 2) return 'STELLAR!';
  return undefined;
}
