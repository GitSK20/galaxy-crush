import { BoardGrid, CellState, GameObjectId, LevelConfig, Tile } from '../types/game';

export const BOARD_SIZE = 8;

let tileCounter = 1;

export function createTile(objectId: GameObjectId, special: Tile['special'] = 'none', isComponent = false): Tile {
  return {
    id: `t_${tileCounter++}`,
    objectId,
    special,
    isComponent,
  };
}

export function randomObjectId(pool: GameObjectId[]): GameObjectId {
  return pool[Math.floor(Math.random() * pool.length)];
}

export function cloneBoard(board: BoardGrid): BoardGrid {
  return board.map((row) =>
    row.map((cell) => ({
      iceLayers: cell.iceLayers,
      asteroidHp: cell.asteroidHp,
      hazardType: cell.hazardType,
      tile: cell.tile ? { ...cell.tile } : null,
    }))
  );
}

export function createInitialBoard(level: LevelConfig): BoardGrid {
  const pool = level.availableObjects;

  for (let attempt = 0; attempt < 30; attempt++) {
    const grid: BoardGrid = Array.from({ length: BOARD_SIZE }, () =>
      Array.from({ length: BOARD_SIZE }, (): CellState => ({
        tile: null,
        iceLayers: 0,
        asteroidHp: 0,
      }))
    );

    // Apply ice blocks
    for (const [r, c, layers] of level.iceCells ?? []) {
      if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
        grid[r][c].iceLayers = layers;
      }
    }

    // Apply asteroids
    for (const [r, c, hp] of level.asteroidCells ?? []) {
      if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
        grid[r][c].asteroidHp = hp;
        grid[r][c].hazardType = 'asteroid';
      }
    }

    // Apply sector-specific hazards (e.g. Rogue Planets in Pulsar Field)
    for (const hazard of level.hazards ?? []) {
      const hp = hazard.hp ?? 1;
      for (const [r, c] of hazard.cells) {
        if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
          grid[r][c].asteroidHp = hp;
          grid[r][c].hazardType = hazard.type;
        }
      }
    }

    // Fill playable cells with no automatic initial matches
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (grid[r][c].asteroidHp > 0) continue;

        const banned = new Set<GameObjectId>();
        if (c >= 2) {
          const t1 = grid[r][c - 1].tile;
          const t2 = grid[r][c - 2].tile;
          if (t1 && t2 && !t1.isComponent && !t2.isComponent && t1.objectId === t2.objectId) {
            banned.add(t1.objectId);
          }
        }
        if (r >= 2) {
          const t1 = grid[r - 1][c].tile;
          const t2 = grid[r - 2][c].tile;
          if (t1 && t2 && !t1.isComponent && !t2.isComponent && t1.objectId === t2.objectId) {
            banned.add(t1.objectId);
          }
        }

        const choices = pool.filter((id) => !banned.has(id));
        const pick = choices.length > 0 ? randomObjectId(choices) : randomObjectId(pool);
        grid[r][c].tile = createTile(pick);
      }
    }

    // Place initial spaceship components cleanly near the top (never row 7)
    const compCount = level.componentCount ?? 0;
    if (compCount > 0) {
      let placed = 0;
      const cols = [1, 3, 5, 2, 4, 6, 0, 7];
      for (const c of cols) {
        if (placed >= compCount) break;
        for (let r = 0; r <= 2; r++) {
          if (grid[r][c].asteroidHp === 0 && grid[r][c].tile) {
            grid[r][c].tile = createTile(grid[r][c].tile!.objectId, 'none', true);
            placed++;
            break;
          }
        }
      }
    }

    // Ensure at least one valid move exists using fast inline check
    if (hasImmediateValidSwap(grid)) {
      return grid;
    }
  }

  // Guaranteed fallback board with forced valid swap at (0,0)-(0,2)
  const fallback: BoardGrid = Array.from({ length: BOARD_SIZE }, (_, r) =>
    Array.from({ length: BOARD_SIZE }, (_, c): CellState => ({
      tile: createTile(pool[(r * 2 + c) % pool.length]),
      iceLayers: 0,
      asteroidHp: 0,
    }))
  );
  if (pool.length >= 2) {
    fallback[0][0].tile = createTile(pool[0]);
    fallback[0][1].tile = createTile(pool[0]);
    fallback[0][2].tile = createTile(pool[1]);
    fallback[1][2].tile = createTile(pool[0]);
  }
  return fallback;
}

function isMatchable(cell: CellState | undefined): boolean {
  return Boolean(cell && cell.asteroidHp === 0 && cell.tile && !cell.tile.isComponent && cell.tile.special !== 'black_hole');
}

function hasImmediateValidSwap(board: BoardGrid): boolean {
  const matchAt = (r: number, c: number, id: GameObjectId): boolean => {
    let h = 1;
    for (let k = c - 1; k >= 0 && isMatchable(board[r][k]) && board[r][k].tile!.objectId === id; k--) h++;
    for (let k = c + 1; k < BOARD_SIZE && isMatchable(board[r][k]) && board[r][k].tile!.objectId === id; k++) h++;
    if (h >= 3) return true;
    let v = 1;
    for (let k = r - 1; k >= 0 && isMatchable(board[k][c]) && board[k][c].tile!.objectId === id; k--) v++;
    for (let k = r + 1; k < BOARD_SIZE && isMatchable(board[k][c]) && board[k][c].tile!.objectId === id; k++) v++;
    return v >= 3;
  };

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (!isMatchable(board[r][c])) continue;
      for (const [dr, dc] of [[0, 1], [1, 0]]) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= BOARD_SIZE || nc >= BOARD_SIZE || !isMatchable(board[nr][nc])) continue;
        const t1 = board[r][c].tile!;
        const t2 = board[nr][nc].tile!;
        if (t1.objectId === t2.objectId) continue;
        board[r][c].tile = t2;
        board[nr][nc].tile = t1;
        const ok = matchAt(r, c, t2.objectId) || matchAt(nr, nc, t1.objectId);
        board[r][c].tile = t1;
        board[nr][nc].tile = t2;
        if (ok) return true;
      }
    }
  }
  return false;
}
