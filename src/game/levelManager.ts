import { BoardGrid, GameObjectId, LevelConfig, LevelObjective } from '../types/game';
import { BOARD_SIZE } from './boardGenerator';

export interface ObjectiveProgress extends LevelObjective {
  current: number;
  remaining: number;
  completed: boolean;
}

export function createObjectiveProgress(level: LevelConfig, board: BoardGrid): ObjectiveProgress[] {
  // Reconcile ice & asteroid targets with actual board counts for rock-solid accuracy
  let actualIce = 0;
  let actualAsteroids = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      actualIce += board[r][c].iceLayers;
      actualAsteroids += board[r][c].asteroidHp;
    }
  }

  return level.objectives.map((obj) => {
    let target = obj.target;
    if (obj.type === 'break_ice' && actualIce > 0) target = actualIce;
    if (obj.type === 'destroy_asteroids' && actualAsteroids > 0) target = actualAsteroids;
    return {
      ...obj,
      target,
      current: 0,
      remaining: target,
      completed: false,
    };
  });
}

export function updateObjectiveProgress(
  objectives: ObjectiveProgress[],
  delta: {
    score: number;
    clearedCounts: Partial<Record<GameObjectId, number>>;
    iceBroken: number;
    asteroidsBroken: number;
    componentsCollected: number;
  }
): ObjectiveProgress[] {
  return objectives.map((obj) => {
    let nextCurrent = obj.current;
    switch (obj.type) {
      case 'score':
        nextCurrent = delta.score;
        break;
      case 'collect_stars':
        nextCurrent += delta.clearedCounts.golden_star ?? 0;
        break;
      case 'clear_object':
        if (obj.objectId) {
          nextCurrent += delta.clearedCounts[obj.objectId] ?? 0;
        }
        break;
      case 'break_ice':
        nextCurrent += delta.iceBroken;
        break;
      case 'destroy_asteroids':
        nextCurrent += delta.asteroidsBroken;
        break;
      case 'collect_components':
        nextCurrent += delta.componentsCollected;
        break;
    }
    const remaining = Math.max(0, obj.target - nextCurrent);
    return {
      ...obj,
      current: nextCurrent,
      remaining,
      completed: remaining === 0,
    };
  });
}

export function areAllObjectivesComplete(objectives: ObjectiveProgress[]): boolean {
  return objectives.every((o) => o.completed);
}

export function summarizeRemainingObjectives(objectives: ObjectiveProgress[]): string {
  const left = objectives.filter((o) => !o.completed);
  if (left.length === 0) return 'All objectives completed!';
  return left.map((o) => `${o.remaining} ${o.label} left`).join(' · ');
}
