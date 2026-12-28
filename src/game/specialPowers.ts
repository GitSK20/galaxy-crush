import { BoardGrid, GameObjectId, GridPos, SpecialPower } from '../types/game';
import { BOARD_SIZE } from './boardGenerator';

export function keyOf(row: number, col: number): string {
  return `${row},${col}`;
}

export function getMostCommonObject(board: BoardGrid, fallback: GameObjectId = 'blue_planet'): GameObjectId {
  const counts = new Map<GameObjectId, number>();
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = board[r][c];
      if (cell.asteroidHp === 0 && cell.tile && !cell.tile.isComponent && cell.tile.special !== 'black_hole') {
        counts.set(cell.tile.objectId, (counts.get(cell.tile.objectId) ?? 0) + 1);
      }
    }
  }
  let bestId = fallback;
  let bestCount = -1;
  for (const [id, count] of counts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      bestId = id;
    }
  }
  return bestId;
}

export function expandSpecialEffect(
  board: BoardGrid,
  row: number,
  col: number,
  cleared: Set<string>,
  visitedSpecials: Set<string>,
  triggeredSpecials: Array<{ pos: GridPos; power: SpecialPower; objectId: GameObjectId }>
): void {
  const k = keyOf(row, col);
  if (visitedSpecials.has(k)) return;
  const cell = board[row][col];
  if (!cell.tile || cell.tile.special === 'none') return;

  visitedSpecials.add(k);
  const power = cell.tile.special;
  const objectId = cell.tile.objectId;
  triggeredSpecials.push({ pos: { row, col }, power, objectId });

  const mark = (r: number, c: number) => {
    if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return;
    const mk = keyOf(r, c);
    cleared.add(mk);
    const target = board[r][c];
    if (target.asteroidHp === 0 && target.tile && target.tile.special !== 'none' && !visitedSpecials.has(mk)) {
      expandSpecialEffect(board, r, c, cleared, visitedSpecials, triggeredSpecials);
    }
  };

  if (power === 'rocket_h') {
    for (let c = 0; c < BOARD_SIZE; c++) mark(row, c);
  } else if (power === 'rocket_v') {
    for (let r = 0; r < BOARD_SIZE; r++) mark(r, col);
  } else if (power === 'supernova') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        mark(row + dr, col + dc);
      }
    }
  } else if (power === 'black_hole') {
    const targetObj = getMostCommonObject(board, objectId);
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const t = board[r][c].tile;
        if (t && !t.isComponent && t.objectId === targetObj && t.special !== 'black_hole') {
          mark(r, c);
        }
      }
    }
  }
}

export interface ComboResolution {
  comboType: string;
  label: string;
  cleared: Set<string>;
  triggeredSpecials: Array<{ pos: GridPos; power: SpecialPower; objectId: GameObjectId }>;
}

export function resolveSpecialCombo(
  board: BoardGrid,
  posA: GridPos,
  posB: GridPos
): ComboResolution | null {
  const tileA = board[posA.row][posA.col].tile;
  const tileB = board[posB.row][posB.col].tile;
  if (!tileA || !tileB) return null;

  const isBH = tileA.special === 'black_hole' || tileB.special === 'black_hole';
  const isDoubleSpecial = tileA.special !== 'none' && tileB.special !== 'none';
  if (!isBH && !isDoubleSpecial) return null;

  const cleared = new Set<string>([keyOf(posA.row, posA.col), keyOf(posB.row, posB.col)]);
  const visitedSpecials = new Set<string>([keyOf(posA.row, posA.col), keyOf(posB.row, posB.col)]);
  const triggeredSpecials: Array<{ pos: GridPos; power: SpecialPower; objectId: GameObjectId }> = [];

  const mark = (r: number, c: number) => {
    if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return;
    const mk = keyOf(r, c);
    cleared.add(mk);
    const t = board[r][c].tile;
    if (board[r][c].asteroidHp === 0 && t && t.special !== 'none' && !visitedSpecials.has(mk)) {
      expandSpecialEffect(board, r, c, cleared, visitedSpecials, triggeredSpecials);
    }
  };

  // Black Hole + Black Hole -> Clear entire board!
  if (tileA.special === 'black_hole' && tileB.special === 'black_hole') {
    triggeredSpecials.push({ pos: posB, power: 'black_hole', objectId: tileB.objectId });
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        cleared.add(keyOf(r, c));
      }
    }
    return { comboType: 'black_hole_wipe', label: 'COSMIC WIPE!', cleared, triggeredSpecials };
  }

  // Black Hole + any other tile/special
  if (isBH) {
    const bhPos = tileA.special === 'black_hole' ? posA : posB;
    const other = tileA.special === 'black_hole' ? tileB : tileA;
    const targetId = other.isComponent ? getMostCommonObject(board) : other.objectId;
    triggeredSpecials.push({ pos: bhPos, power: 'black_hole', objectId: targetId });

    const convertTo = other.special !== 'none' ? other.special : null;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const cell = board[r][c];
        if (cell.asteroidHp > 0 || !cell.tile || cell.tile.isComponent || cell.tile.special === 'black_hole') continue;
        if (cell.tile.objectId === targetId) {
          if (convertTo === 'rocket_h' || convertTo === 'rocket_v') {
            cell.tile.special = Math.random() < 0.5 ? 'rocket_h' : 'rocket_v';
          } else if (convertTo === 'supernova') {
            cell.tile.special = 'supernova';
          }
          mark(r, c);
        }
      }
    }

    return convertTo
      ? { comboType: 'singularity_storm', label: 'SINGULARITY STORM!', cleared, triggeredSpecials }
      : { comboType: 'black_hole_zap', label: 'BLACK HOLE!', cleared, triggeredSpecials };
  }

  // Supernova + Supernova -> Mega 5x5 Blast
  if (tileA.special === 'supernova' && tileB.special === 'supernova') {
    triggeredSpecials.push({ pos: posB, power: 'supernova', objectId: tileB.objectId });
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        mark(posB.row + dr, posB.col + dc);
      }
    }
    return { comboType: 'mega_supernova', label: 'MEGA SUPERNOVA!', cleared, triggeredSpecials };
  }

  // Rocket + Supernova -> 3-row & 3-col Plasma Cross
  if (tileA.special === 'supernova' || tileB.special === 'supernova') {
    for (let d = -1; d <= 1; d++) {
      const rr = posB.row + d;
      const cc = posB.col + d;
      if (rr >= 0 && rr < BOARD_SIZE) {
        triggeredSpecials.push({ pos: { row: rr, col: posB.col }, power: 'rocket_h', objectId: tileB.objectId });
        for (let c = 0; c < BOARD_SIZE; c++) mark(rr, c);
      }
      if (cc >= 0 && cc < BOARD_SIZE) {
        triggeredSpecials.push({ pos: { row: posB.row, col: cc }, power: 'rocket_v', objectId: tileA.objectId });
        for (let r = 0; r < BOARD_SIZE; r++) mark(r, cc);
      }
    }
    return { comboType: 'plasma_cross', label: 'PLASMA CROSS!', cleared, triggeredSpecials };
  }

  // Rocket + Rocket -> Cross Laser
  triggeredSpecials.push({ pos: posB, power: 'rocket_h', objectId: tileA.objectId });
  triggeredSpecials.push({ pos: posB, power: 'rocket_v', objectId: tileB.objectId });
  for (let c = 0; c < BOARD_SIZE; c++) mark(posB.row, c);
  for (let r = 0; r < BOARD_SIZE; r++) mark(r, posB.col);
  return { comboType: 'cross_rocket', label: 'CROSS ROCKET!', cleared, triggeredSpecials };
}
