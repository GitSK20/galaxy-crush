import { BoardGrid, GameObjectId, GridPos, TileFallMove } from '../types/game';
import { BOARD_SIZE, createTile, randomObjectId } from './boardGenerator';

export interface GravityResult {
  collectedComponents: GridPos[];
  falls: TileFallMove[];
}

/**
 * Drops tiles downward within each column around immovable asteroids,
 * collects spaceship components that reach the bottom row (row === 7),
 * refills empty non-asteroid slots from the top, and records exact fall paths
 * for smooth 60fps animation.
 */
export function applyGravityAndRefill(board: BoardGrid, pool: GameObjectId[]): GravityResult {
  const collectedComponents: GridPos[] = [];
  const falls: TileFallMove[] = [];

  for (let c = 0; c < BOARD_SIZE; c++) {
    // Divide column into segments separated by immovable asteroids
    let segEnd = BOARD_SIZE - 1;
    while (segEnd >= 0) {
      if (board[segEnd][c].asteroidHp > 0) {
        segEnd--;
        continue;
      }
      let segStart = segEnd;
      while (segStart - 1 >= 0 && board[segStart - 1][c].asteroidHp === 0) {
        segStart--;
      }

      // Collect non-null tiles bottom-to-top inside segment
      let writeR = segEnd;
      for (let readR = segEnd; readR >= segStart; readR--) {
        const tile = board[readR][c].tile;
        if (!tile) continue;
        if (writeR !== readR) {
          board[writeR][c].tile = tile;
          board[readR][c].tile = null;
          falls.push({
            tileId: tile.id,
            fromRow: readR,
            fromCol: c,
            toRow: writeR,
            toCol: c,
            isNew: false,
          });
        }
        writeR--;
      }

      // Refill remaining top slots of segment, staggering spawn heights above segment top
      const spawnCount = writeR - segStart + 1;
      for (let r = writeR; r >= segStart; r--) {
        const newTile = createTile(randomObjectId(pool));
        board[r][c].tile = newTile;
        const offsetAbove = spawnCount - (r - segStart);
        falls.push({
          tileId: newTile.id,
          fromRow: segStart - offsetAbove,
          fromCol: c,
          toRow: r,
          toCol: c,
          isNew: true,
        });
      }

      segEnd = segStart - 1;
    }

    // Collect any spaceship component resting on the bottom row
    const bottomCell = board[BOARD_SIZE - 1][c];
    if (bottomCell.asteroidHp === 0 && bottomCell.tile?.isComponent) {
      collectedComponents.push({ row: BOARD_SIZE - 1, col: c });
      const replacement = createTile(randomObjectId(pool));
      bottomCell.tile = replacement;
      falls.push({
        tileId: replacement.id,
        fromRow: -1,
        fromCol: c,
        toRow: BOARD_SIZE - 1,
        toCol: c,
        isNew: true,
      });
    }
  }

  return { collectedComponents, falls };
}
