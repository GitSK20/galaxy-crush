import {
  BoardGrid,
  BoosterId,
  CascadeStepEvent,
  GameObjectId,
  GridPos,
  LevelConfig,
  MoveResult,
  SpecialPower,
  TileFallMove,
} from '../types/game';
import { ALL_GAME_OBJECT_IDS } from '../data/gameObjects';
import { BOARD_SIZE, cloneBoard, createTile } from './boardGenerator';
import { findMatches, findValidMove } from './matchDetector';
import { applyGravityAndRefill } from './gravityEngine';
import { calculateMatchScore, calculateSpecialComboScore, getComboLabel } from './scoringEngine';
import { expandSpecialEffect, keyOf, resolveSpecialCombo } from './specialPowers';

function emptyCounts(): Record<GameObjectId, number> {
  return {
    blue_planet: 0,
    red_planet: 0,
    golden_star: 0,
    purple_galaxy: 0,
    green_moon: 0,
    orange_solar: 0,
    spiral_galaxy: 0,
    ringed_gas_giant: 0,
    black_hole: 0,
    planetary_nebula: 0,
    pulsar: 0,
  };
}

export function areAdjacent(a: GridPos, b: GridPos): boolean {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;
}

export function shuffleBoardTiles(board: BoardGrid, pool: GameObjectId[] = ALL_GAME_OBJECT_IDS): BoardGrid {
  const next = cloneBoard(board);
  const positions: GridPos[] = [];
  const ids: GameObjectId[] = [];

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = next[r][c];
      if (cell.asteroidHp === 0 && cell.tile && !cell.tile.isComponent && cell.tile.special !== 'black_hole') {
        positions.push({ row: r, col: c });
        ids.push(cell.tile.objectId);
      }
    }
  }

  for (let attempt = 0; attempt < 25; attempt++) {
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    positions.forEach((p, idx) => {
      if (next[p.row][p.col].tile) {
        next[p.row][p.col].tile!.objectId = ids[idx];
      }
    });
    if (findMatches(next).length === 0 && findValidMove(next) !== null) {
      return next;
    }
  }

  // Fallback: guarantee at least one legal swap
  if (positions.length >= 4) {
    const id = pool[0] ?? ALL_GAME_OBJECT_IDS[0];
    const alt = pool[1] ?? ALL_GAME_OBJECT_IDS[1];
    for (let r = 0; r < BOARD_SIZE - 1; r++) {
      for (let c = 0; c < BOARD_SIZE - 2; c++) {
        const ok = (rr: number, cc: number) =>
          next[rr][cc].asteroidHp === 0 &&
          next[rr][cc].tile &&
          !next[rr][cc].tile!.isComponent &&
          next[rr][cc].tile!.special !== 'black_hole';
        if (ok(r, c) && ok(r, c + 1) && ok(r, c + 2) && ok(r + 1, c + 2)) {
          next[r][c].tile!.objectId = id;
          next[r][c + 1].tile!.objectId = id;
          next[r][c + 2].tile!.objectId = alt;
          next[r + 1][c + 2].tile!.objectId = id;
          return next;
        }
      }
    }
  }

  return next;
}

function applyClearSet(
  board: BoardGrid,
  cleared: Set<string>,
  spawns: Map<string, { objectId: GameObjectId; special: SpecialPower }>,
  pool: GameObjectId[],
  counts: Record<GameObjectId, number>
): {
  clearedCells: GridPos[];
  brokenIce: GridPos[];
  brokenAsteroids: GridPos[];
  collectedComponents: GridPos[];
  spawnedSpecials: Array<{ pos: GridPos; power: SpecialPower; objectId: GameObjectId }>;
  falls: TileFallMove[];
} {
  const clearedCells: GridPos[] = [];
  const brokenIce: GridPos[] = [];
  const brokenAsteroids: GridPos[] = [];
  const spawnedSpecials: Array<{ pos: GridPos; power: SpecialPower; objectId: GameObjectId }> = [];

  for (const key of cleared) {
    const [row, col] = key.split(',').map(Number);
    if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) continue;
    const cell = board[row][col];

    // Asteroid absorbs damage first
    if (cell.asteroidHp > 0) {
      cell.asteroidHp -= 1;
      brokenAsteroids.push({ row, col });
      continue;
    }

    // Never destroy spaceship components by matching/blasts — they fall to row 7 to be collected
    if (cell.tile?.isComponent) continue;

    // Damage ice block underneath
    if (cell.iceLayers > 0) {
      cell.iceLayers -= 1;
      brokenIce.push({ row, col });
    }

    if (cell.tile) {
      if (cell.tile.special !== 'black_hole') {
        counts[cell.tile.objectId] += 1;
      }
      clearedCells.push({ row, col });
    }

    const spawn = spawns.get(key);
    if (spawn) {
      cell.tile = createTile(spawn.objectId, spawn.special, false);
      spawnedSpecials.push({ pos: { row, col }, power: spawn.special, objectId: spawn.objectId });
    } else {
      cell.tile = null;
    }
  }

  const gravity = applyGravityAndRefill(board, pool);
  return {
    clearedCells,
    brokenIce,
    brokenAsteroids,
    collectedComponents: gravity.collectedComponents,
    spawnedSpecials,
    falls: gravity.falls,
  };
}

function runCascadeLoop(
  board: BoardGrid,
  pool: GameObjectId[],
  startingCombo: number,
  events: CascadeStepEvent[],
  counts: Record<GameObjectId, number>,
  totals: { points: number; ice: number; asteroids: number; components: number }
): void {
  let combo = startingCombo;
  for (let safety = 0; safety < 20; safety++) {
    const groups = findMatches(board);
    if (groups.length === 0) break;

    combo += 1;
    const cleared = new Set<string>();
    const visitedSpecials = new Set<string>();
    const triggeredSpecials: Array<{ pos: GridPos; power: SpecialPower; objectId: GameObjectId }> = [];
    const spawns = new Map<string, { objectId: GameObjectId; special: SpecialPower }>();
    let stepPoints = 0;

    for (const g of groups) {
      let spawnPos: GridPos | null = null;
      if (g.spawnSpecial !== 'none') {
        spawnPos = g.cells[Math.floor(g.cells.length / 2)];
        spawns.set(keyOf(spawnPos.row, spawnPos.col), {
          objectId: g.objectId,
          special: g.spawnSpecial,
        });
      }

      for (const p of g.cells) {
        const k = keyOf(p.row, p.col);
        cleared.add(k);
        // Also damage adjacent asteroid rocks (classic Candy Crush obstacle feel!)
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nr = p.row + dr;
          const nc = p.col + dc;
          if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc].asteroidHp > 0) {
            cleared.add(keyOf(nr, nc));
          }
        }
        const t = board[p.row][p.col].tile;
        if (t && t.special !== 'none' && !visitedSpecials.has(k)) {
          expandSpecialEffect(board, p.row, p.col, cleared, visitedSpecials, triggeredSpecials);
        }
      }

      stepPoints += calculateMatchScore(g.cells.length, combo, g.spawnSpecial);
    }

    const boardBeforeClear = cloneBoard(board);
    const applied = applyClearSet(board, cleared, spawns, pool, counts);
    const boardAfter = cloneBoard(board);
    totals.points += stepPoints;
    totals.ice += applied.brokenIce.length;
    totals.asteroids += applied.brokenAsteroids.length;
    totals.components += applied.collectedComponents.length;

    events.push({
      clearedCells: applied.clearedCells,
      triggeredSpecials,
      spawnedSpecials: applied.spawnedSpecials,
      brokenIce: applied.brokenIce,
      brokenAsteroids: applied.brokenAsteroids,
      collectedComponents: applied.collectedComponents,
      pointsEarned: stepPoints,
      comboCount: combo,
      label: getComboLabel(combo),
      boardBeforeClear,
      boardAfter,
      falls: applied.falls,
    });
  }
}

export function executeSwap(
  board: BoardGrid,
  posA: GridPos,
  posB: GridPos,
  level: LevelConfig
): MoveResult {
  const counts = emptyCounts();
  if (!areAdjacent(posA, posB)) {
    return {
      valid: false,
      isSpecialCombo: false,
      nextBoard: board,
      events: [],
      totalPoints: 0,
      clearedCounts: counts,
      iceBroken: 0,
      asteroidsBroken: 0,
      componentsCollected: 0,
      shuffled: false,
    };
  }

  const next = cloneBoard(board);
  const ca = next[posA.row][posA.col];
  const cb = next[posB.row][posB.col];
  if (ca.asteroidHp > 0 || cb.asteroidHp > 0 || !ca.tile || !cb.tile) {
    return {
      valid: false,
      isSpecialCombo: false,
      nextBoard: board,
      events: [],
      totalPoints: 0,
      clearedCounts: counts,
      iceBroken: 0,
      asteroidsBroken: 0,
      componentsCollected: 0,
      shuffled: false,
    };
  }

  // Perform swap
  const temp = ca.tile;
  ca.tile = cb.tile;
  cb.tile = temp;

  const events: CascadeStepEvent[] = [];
  const totals = { points: 0, ice: 0, asteroids: 0, components: 0 };
  const pool = level.availableObjects;

  // Check Special + Special or Black Hole swap
  const combo = resolveSpecialCombo(next, posA, posB);
  if (combo) {
    const boardBeforeClear = cloneBoard(next);
    const comboScore = calculateSpecialComboScore(combo.comboType);
    const applied = applyClearSet(next, combo.cleared, new Map(), pool, counts);
    const boardAfter = cloneBoard(next);
    totals.points += comboScore;
    totals.ice += applied.brokenIce.length;
    totals.asteroids += applied.brokenAsteroids.length;
    totals.components += applied.collectedComponents.length;

    events.push({
      clearedCells: applied.clearedCells,
      triggeredSpecials: combo.triggeredSpecials,
      spawnedSpecials: [],
      brokenIce: applied.brokenIce,
      brokenAsteroids: applied.brokenAsteroids,
      collectedComponents: applied.collectedComponents,
      pointsEarned: comboScore,
      comboCount: 1,
      label: combo.label,
      boardBeforeClear,
      boardAfter,
      falls: applied.falls,
    });

    runCascadeLoop(next, pool, 1, events, counts, totals);
    let shuffled = false;
    let finalBoard = next;
    if (!findValidMove(finalBoard)) {
      finalBoard = shuffleBoardTiles(finalBoard, pool);
      shuffled = true;
    }

    return {
      valid: true,
      isSpecialCombo: true,
      comboName: combo.label,
      nextBoard: finalBoard,
      events,
      totalPoints: totals.points,
      clearedCounts: counts,
      iceBroken: totals.ice,
      asteroidsBroken: totals.asteroids,
      componentsCollected: totals.components,
      shuffled,
    };
  }

  // Check normal match groups
  const groups = findMatches(next);
  if (groups.length === 0) {
    return {
      valid: false,
      isSpecialCombo: false,
      nextBoard: board,
      events: [],
      totalPoints: 0,
      clearedCounts: counts,
      iceBroken: 0,
      asteroidsBroken: 0,
      componentsCollected: 0,
      shuffled: false,
    };
  }

  // Process initial match preferring swapped cells for special spawns
  const cleared = new Set<string>();
  const visitedSpecials = new Set<string>();
  const triggeredSpecials: Array<{ pos: GridPos; power: SpecialPower; objectId: GameObjectId }> = [];
  const spawns = new Map<string, { objectId: GameObjectId; special: SpecialPower }>();
  let stepPoints = 0;

  for (const g of groups) {
    if (g.spawnSpecial !== 'none') {
      const pref =
        g.cells.find((p) => (p.row === posB.row && p.col === posB.col) || (p.row === posA.row && p.col === posA.col)) ??
        g.cells[Math.floor(g.cells.length / 2)];
      spawns.set(keyOf(pref.row, pref.col), {
        objectId: g.objectId,
        special: g.spawnSpecial,
      });
    }

    for (const p of g.cells) {
      const k = keyOf(p.row, p.col);
      cleared.add(k);
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nr = p.row + dr;
        const nc = p.col + dc;
        if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && next[nr][nc].asteroidHp > 0) {
          cleared.add(keyOf(nr, nc));
        }
      }
      const t = next[p.row][p.col].tile;
      if (t && t.special !== 'none' && !visitedSpecials.has(k)) {
        expandSpecialEffect(next, p.row, p.col, cleared, visitedSpecials, triggeredSpecials);
      }
    }

    stepPoints += calculateMatchScore(g.cells.length, 1, g.spawnSpecial);
  }

  const boardBeforeClear = cloneBoard(next);
  const applied = applyClearSet(next, cleared, spawns, pool, counts);
  const boardAfter = cloneBoard(next);
  totals.points += stepPoints;
  totals.ice += applied.brokenIce.length;
  totals.asteroids += applied.brokenAsteroids.length;
  totals.components += applied.collectedComponents.length;

  events.push({
    clearedCells: applied.clearedCells,
    triggeredSpecials,
    spawnedSpecials: applied.spawnedSpecials,
    brokenIce: applied.brokenIce,
    brokenAsteroids: applied.brokenAsteroids,
    collectedComponents: applied.collectedComponents,
    pointsEarned: stepPoints,
    comboCount: 1,
    boardBeforeClear,
    boardAfter,
    falls: applied.falls,
  });

  runCascadeLoop(next, pool, 1, events, counts, totals);

  let shuffled = false;
  let finalBoard = next;
  if (!findValidMove(finalBoard)) {
    finalBoard = shuffleBoardTiles(finalBoard, pool);
    shuffled = true;
  }

  return {
    valid: true,
    isSpecialCombo: false,
    nextBoard: finalBoard,
    events,
    totalPoints: totals.points,
    clearedCounts: counts,
    iceBroken: totals.ice,
    asteroidsBroken: totals.asteroids,
    componentsCollected: totals.components,
    shuffled,
  };
}

export function executeBooster(
  board: BoardGrid,
  booster: BoosterId,
  target: GridPos,
  level: LevelConfig
): MoveResult {
  const counts = emptyCounts();
  const pool = level.availableObjects;

  if (booster === 'warp_shuffle') {
    const hasLens = level.availablePhenomena?.includes('gravitational_lens');
    const next = shuffleBoardTiles(board, pool);
    return {
      valid: true,
      isSpecialCombo: false,
      comboName: hasLens ? 'GRAVITATIONAL LENS!' : 'WARP SHUFFLE!',
      nextBoard: next,
      events: [],
      totalPoints: 0,
      clearedCounts: counts,
      iceBroken: 0,
      asteroidsBroken: 0,
      componentsCollected: 0,
      shuffled: true,
    };
  }

  const next = cloneBoard(board);
  const cleared = new Set<string>();
  const visitedSpecials = new Set<string>();
  const triggeredSpecials: Array<{ pos: GridPos; power: SpecialPower; objectId: GameObjectId }> = [];

  const mark = (r: number, c: number) => {
    if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return;
    const mk = keyOf(r, c);
    cleared.add(mk);
    const t = next[r][c].tile;
    if (next[r][c].asteroidHp === 0 && t && t.special !== 'none' && !visitedSpecials.has(mk)) {
      expandSpecialEffect(next, r, c, cleared, visitedSpecials, triggeredSpecials);
    }
  };

  const hasCME = level.availablePhenomena?.includes('coronal_mass_ejection');
  const hasQuasar = level.availablePhenomena?.includes('quasar_jet');

  if (booster === 'ion_hammer') {
    if (hasCME) {
      // Coronal Mass Ejection blasts a 3x3 solar flare shockwave!
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          mark(target.row + dr, target.col + dc);
        }
      }
      triggeredSpecials.push({ pos: target, power: 'supernova', objectId: pool[0] ?? 'golden_star' });
    } else {
      mark(target.row, target.col);
      triggeredSpecials.push({ pos: target, power: 'supernova', objectId: 'golden_star' });
    }
  } else if (booster === 'row_rocket') {
    triggeredSpecials.push({ pos: target, power: 'rocket_h', objectId: hasQuasar ? 'pulsar' : 'blue_planet' });
    for (let c = 0; c < BOARD_SIZE; c++) mark(target.row, c);
  }

  const events: CascadeStepEvent[] = [];
  const totals = { points: hasCME && booster === 'ion_hammer' ? 320 : 180, ice: 0, asteroids: 0, components: 0 };
  const boardBeforeClear = cloneBoard(next);
  const applied = applyClearSet(next, cleared, new Map(), pool, counts);
  const boardAfter = cloneBoard(next);
  totals.ice += applied.brokenIce.length;
  totals.asteroids += applied.brokenAsteroids.length;
  totals.components += applied.collectedComponents.length;

  events.push({
    clearedCells: applied.clearedCells,
    triggeredSpecials,
    spawnedSpecials: [],
    brokenIce: applied.brokenIce,
    brokenAsteroids: applied.brokenAsteroids,
    collectedComponents: applied.collectedComponents,
    pointsEarned: totals.points,
    comboCount: 1,
    label:
      booster === 'row_rocket'
        ? hasQuasar
          ? 'QUASAR JET!'
          : 'ROW ROCKET!'
        : hasCME
        ? 'CME ERUPTION!'
        : 'ION ZAP!',
    boardBeforeClear,
    boardAfter,
    falls: applied.falls,
  });

  runCascadeLoop(next, pool, 1, events, counts, totals);

  let shuffled = false;
  let finalBoard = next;
  if (!findValidMove(finalBoard)) {
    finalBoard = shuffleBoardTiles(finalBoard, pool);
    shuffled = true;
  }

  return {
    valid: true,
    isSpecialCombo: true,
    nextBoard: finalBoard,
    events,
    totalPoints: totals.points,
    clearedCounts: counts,
    iceBroken: totals.ice,
    asteroidsBroken: totals.asteroids,
    componentsCollected: totals.components,
    shuffled,
  };
}
