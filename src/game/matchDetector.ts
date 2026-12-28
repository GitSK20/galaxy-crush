import { BoardGrid, GameObjectId, GridPos, MatchGroup, SpecialPower } from '../types/game';
import { BOARD_SIZE } from './boardGenerator';

interface LineRun {
  dir: 'h' | 'v';
  objectId: GameObjectId;
  length: number;
  cells: GridPos[];
}

function isMatchableTile(board: BoardGrid, r: number, c: number): GameObjectId | null {
  if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return null;
  const cell = board[r][c];
  if (cell.asteroidHp > 0 || !cell.tile) return null;
  if (cell.tile.isComponent || cell.tile.special === 'black_hole') return null;
  return cell.tile.objectId;
}

export function findMatches(board: BoardGrid): MatchGroup[] {
  const runs: LineRun[] = [];

  // Horizontal runs
  for (let r = 0; r < BOARD_SIZE; r++) {
    let c = 0;
    while (c < BOARD_SIZE) {
      const id = isMatchableTile(board, r, c);
      if (!id) {
        c++;
        continue;
      }
      let end = c + 1;
      while (end < BOARD_SIZE && isMatchableTile(board, r, end) === id) {
        end++;
      }
      if (end - c >= 3) {
        const cells: GridPos[] = [];
        for (let k = c; k < end; k++) cells.push({ row: r, col: k });
        runs.push({ dir: 'h', objectId: id, length: end - c, cells });
      }
      c = end;
    }
  }

  // Vertical runs
  for (let c = 0; c < BOARD_SIZE; c++) {
    let r = 0;
    while (r < BOARD_SIZE) {
      const id = isMatchableTile(board, r, c);
      if (!id) {
        r++;
        continue;
      }
      let end = r + 1;
      while (end < BOARD_SIZE && isMatchableTile(board, end, c) === id) {
        end++;
      }
      if (end - r >= 3) {
        const cells: GridPos[] = [];
        for (let k = r; k < end; k++) cells.push({ row: k, col: c });
        runs.push({ dir: 'v', objectId: id, length: end - r, cells });
      }
      r = end;
    }
  }

  if (runs.length === 0) return [];

  // Group intersecting runs of the same objectId into connected clusters (handles L/T/cross)
  const visited = new Array<boolean>(runs.length).fill(false);
  const groups: MatchGroup[] = [];

  const shareCell = (a: LineRun, b: LineRun): boolean => {
    if (a.objectId !== b.objectId) return false;
    return a.cells.some((pa) => b.cells.some((pb) => pa.row === pb.row && pa.col === pb.col));
  };

  for (let i = 0; i < runs.length; i++) {
    if (visited[i]) continue;
    visited[i] = true;
    const queue: LineRun[] = [runs[i]];
    const clusterRuns: LineRun[] = [];

    while (queue.length > 0) {
      const cur = queue.shift()!;
      clusterRuns.push(cur);
      for (let j = 0; j < runs.length; j++) {
        if (!visited[j] && shareCell(cur, runs[j])) {
          visited[j] = true;
          queue.push(runs[j]);
        }
      }
    }

    const cellMap = new Map<string, GridPos>();
    let maxH = 0;
    let maxV = 0;
    for (const run of clusterRuns) {
      if (run.dir === 'h') maxH = Math.max(maxH, run.length);
      else maxV = Math.max(maxV, run.length);
      for (const pos of run.cells) {
        cellMap.set(`${pos.row},${pos.col}`, pos);
      }
    }

    const hasIntersection = maxH >= 3 && maxV >= 3;
    let spawnSpecial: SpecialPower = 'none';
    if (maxH >= 5 || maxV >= 5) {
      spawnSpecial = 'black_hole';
    } else if (hasIntersection) {
      spawnSpecial = 'supernova';
    } else if (maxH === 4) {
      spawnSpecial = 'rocket_h';
    } else if (maxV === 4) {
      spawnSpecial = 'rocket_v';
    }

    groups.push({
      objectId: clusterRuns[0].objectId,
      cells: Array.from(cellMap.values()),
      maxHorizontal: maxH,
      maxVertical: maxV,
      hasIntersection,
      spawnSpecial,
    });
  }

  return groups;
}

export function findValidMove(board: BoardGrid): [GridPos, GridPos] | null {
  let best: [GridPos, GridPos] | null = null;
  let bestScore = -1;

  const checkSwap = (a: GridPos, b: GridPos) => {
    const ca = board[a.row][a.col];
    const cb = board[b.row][b.col];
    if (ca.asteroidHp > 0 || cb.asteroidHp > 0 || !ca.tile || !cb.tile) return;

    // Special combo or Black Hole swap is always valid & highest priority
    if (
      ca.tile.special === 'black_hole' ||
      cb.tile.special === 'black_hole' ||
      (ca.tile.special !== 'none' && cb.tile.special !== 'none')
    ) {
      if (bestScore < 1000) {
        bestScore = 1000;
        best = [a, b];
      }
      return;
    }

    if (ca.tile.isComponent || cb.tile.isComponent) return;
    if (ca.tile.objectId === cb.tile.objectId) return;

    const tmp = ca.tile;
    ca.tile = cb.tile;
    cb.tile = tmp;
    const matches = findMatches(board);
    cb.tile = ca.tile;
    ca.tile = tmp;

    if (matches.length > 0) {
      const score = matches.reduce((sum, g) => sum + g.cells.length, 0);
      if (score > bestScore) {
        bestScore = score;
        best = [a, b];
      }
    }
  };

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (c + 1 < BOARD_SIZE) checkSwap({ row: r, col: c }, { row: r, col: c + 1 });
      if (r + 1 < BOARD_SIZE) checkSwap({ row: r, col: c }, { row: r + 1, col: c });
    }
  }

  return best;
}
