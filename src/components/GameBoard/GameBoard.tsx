import React, { useMemo, useRef } from 'react';
import { PanResponder, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import {
  BlurMask,
  Canvas,
  Circle,
  Group,
  Image as SkiaImage,
  Rect,
  RoundedRect,
  SkImage,
  useImage,
} from '@shopify/react-native-skia';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { BoardGrid, GridPos, SpecialPower, Tile, TileFallMove } from '../../types/game';
import { BOARD_SIZE } from '../../game/boardGenerator';
import { CELESTIAL_SPRITES, CelestialSpriteKey, OBJECT_SPRITE_KEY } from '../../data/celestialAssets';
import { GAME_OBJECTS } from '../../data/gameObjects';
import { COLORS, RADII } from '../../theme';
import {
  appendCellBlastFx,
  BlastDrawBatch,
  getBlastSpec,
  getTileClearTransform,
} from './blastEffects';

export type BoardAnimState =
  | { type: 'idle' }
  | { type: 'swap'; from: GridPos; to: GridPos; progress: number; invalid?: boolean }
  | {
      type: 'clear';
      clearedSet: Set<string>;
      triggeredSpecials: Array<{ pos: GridPos; power: SpecialPower; color: string }>;
      brokenIceSet: Set<string>;
      progress: number;
    }
  | { type: 'fall'; falls: Map<string, TileFallMove>; progress: number };

export interface FloatingPopup {
  id: string;
  text: string;
  row: number;
  col: number;
  color: string;
}

interface Props {
  board: BoardGrid;
  anim: BoardAnimState;
  selected: GridPos | null;
  hint: [GridPos, GridPos] | null;
  disabled: boolean;
  bannerText: string | null;
  popups: FloatingPopup[];
  shakeX: number;
  shakeY: number;
  pulsePhase: number;
  armedBoosterLabel: string | null;
  onCellPress: (pos: GridPos) => void;
  onSwipeSwap: (from: GridPos, to: GridPos) => void;
}

function easeOutBounceMicro(t: number): number {
  if (t < 0.72) {
    const p = t / 0.72;
    return p * p * 1.03;
  }
  const p = (t - 0.72) / 0.28;
  return 1.03 - Math.sin(p * Math.PI) * 0.05;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function keyOf(r: number, c: number) {
  return `${r},${c}`;
}

export function GameBoard({
  board,
  anim,
  selected,
  hint,
  disabled,
  bannerText,
  popups,
  shakeX,
  shakeY,
  pulsePhase,
  armedBoosterLabel,
  onCellPress,
  onSwipeSwap,
}: Props) {
  const { width, height } = useWindowDimensions();
  const maxBoardWidth = Math.min(width - 10, 520);
  const maxBoardHeight = Math.max(320, height * 0.62);
  const frameSize = Math.floor(Math.min(maxBoardWidth, maxBoardHeight));
  const framePad = 4;
  const cellSize = Math.floor((frameSize - framePad * 2) / BOARD_SIZE);
  const gridPx = cellSize * BOARD_SIZE;

  const imgSpiral = useImage(CELESTIAL_SPRITES.spiral_galaxy);
  const imgBlackHole = useImage(CELESTIAL_SPRITES.black_hole);
  const imgPulsar = useImage(CELESTIAL_SPRITES.pulsar);
  const imgGasGiant = useImage(CELESTIAL_SPRITES.ringed_gas_giant);
  const imgNebula = useImage(CELESTIAL_SPRITES.planetary_nebula);
  const imgSupernova = useImage(CELESTIAL_SPRITES.supernova_remnant);
  const imgComet = useImage(CELESTIAL_SPRITES.comet_nucleus);
  const imgMagnetar = useImage(CELESTIAL_SPRITES.magnetar);
  const imgSun = useImage(CELESTIAL_SPRITES.sun_orb);
  const imgWarpLens = useImage(CELESTIAL_SPRITES.warp_lens);
  const imgCME = useImage(CELESTIAL_SPRITES.coronal_mass_ejection);
  const imgAsteroid = useImage(CELESTIAL_SPRITES.cratered_asteroid);
  const imgRogue = useImage(CELESTIAL_SPRITES.rogue_planet);
  const imgProbe = useImage(CELESTIAL_SPRITES.deep_space_probe);
  const imgGRB = useImage(CELESTIAL_SPRITES.gamma_ray_burst);

  const spriteMap: Record<CelestialSpriteKey, SkImage | null> = {
    spiral_galaxy: imgSpiral,
    black_hole: imgBlackHole,
    pulsar: imgPulsar,
    ringed_gas_giant: imgGasGiant,
    planetary_nebula: imgNebula,
    supernova_remnant: imgSupernova,
    comet_nucleus: imgComet,
    magnetar: imgMagnetar,
    quasar_jet: imgPulsar,
    gravitational_lens: imgBlackHole,
    coronal_mass_ejection: imgCME,
    sun_orb: imgSun,
    warp_lens: imgWarpLens,
    gamma_ray_burst: imgGRB,
    cratered_asteroid: imgAsteroid,
    rogue_planet: imgRogue,
    deep_space_probe: imgProbe,
    plasma_ion_thruster: imgPulsar,
  };

  const dragStartCell = useRef<GridPos | null>(null);
  const didSwipe = useRef(false);

  const cellFromEvent = (locationX: number, locationY: number): GridPos | null => {
    const col = Math.floor(locationX / cellSize);
    const row = Math.floor(locationY / cellSize);
    if (row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE) {
      return { row, col };
    }
    return null;
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !disabled,
        onMoveShouldSetPanResponder: () => !disabled,
        onPanResponderGrant: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          dragStartCell.current = cellFromEvent(locationX, locationY);
          didSwipe.current = false;
        },
        onPanResponderMove: (_, gs) => {
          if (disabled || armedBoosterLabel || didSwipe.current || !dragStartCell.current) return;
          const threshold = Math.max(16, cellSize * 0.34);
          if (Math.hypot(gs.dx, gs.dy) < threshold) return;

          const start = dragStartCell.current;
          let target: GridPos;
          if (Math.abs(gs.dx) > Math.abs(gs.dy)) {
            target = { row: start.row, col: start.col + (gs.dx > 0 ? 1 : -1) };
          } else {
            target = { row: start.row + (gs.dy > 0 ? 1 : -1), col: start.col };
          }

          if (target.row >= 0 && target.row < BOARD_SIZE && target.col >= 0 && target.col < BOARD_SIZE) {
            didSwipe.current = true;
            onSwipeSwap(start, target);
          }
        },
        onPanResponderRelease: () => {
          if (!disabled && !didSwipe.current && dragStartCell.current) {
            onCellPress(dragStartCell.current);
          }
          dragStartCell.current = null;
          didSwipe.current = false;
        },
        onPanResponderTerminate: () => {
          dragStartCell.current = null;
          didSwipe.current = false;
        },
      }),
    [cellSize, disabled, armedBoosterLabel, onCellPress, onSwipeSwap]
  );

  const clearFx = useMemo<BlastDrawBatch>(() => {
    const empty: BlastDrawBatch = { particles: [], rings: [], beams: [] };
    if (anim.type !== 'clear') return empty;
    for (const k of anim.clearedSet) {
      const [rr, cc] = k.split(',').map(Number);
      const cell = board[rr]?.[cc];
      const spec = getBlastSpec(cell?.tile, Boolean(cell && cell.asteroidHp > 0), cell?.hazardType);
      const cx = (cc + 0.5) * cellSize;
      const cy = (rr + 0.5) * cellSize;
      appendCellBlastFx(empty, spec, cx, cy, rr, cc, cellSize, anim.progress);
    }
    return empty;
  }, [anim, board, cellSize]);

  const drawTile = (
    tile: Tile,
    row: number,
    col: number,
    cx: number,
    cy: number,
    scale: number,
    opacity: number,
    extraRot: number = 0
  ) => {
    // Exact port of TileVisual.gd phase offset so neighbors never move in sync
    const phase = (row * 7 + col * 13) * 0.73;
    const elapsed = pulsePhase;
    const t = elapsed + phase;
    const isIdle = anim.type === 'idle';
    const isSelectedTile = Boolean(selected && selected.row === row && selected.col === col && isIdle);
    const TAU = Math.PI * 2;

    // Preserve continuous spin angle during clear so rotating objects never snap back to 0°
    let rot = extraRot;
    if (!isIdle && (tile.special === 'black_hole' || tile.objectId === 'black_hole')) {
      rot = (elapsed * degToRad(40.0) + phase) % TAU + extraRot;
    } else if (!isIdle && (tile.objectId === 'spiral_galaxy' || tile.objectId === 'purple_galaxy')) {
      rot = (elapsed * degToRad(7.0) + phase) % TAU + extraRot;
    } else if (!isIdle && tile.objectId === 'golden_star') {
      rot = (elapsed * degToRad(4.0) + phase) % TAU + extraRot;
    }
    let bobY = 0;
    let breathe = 1;
    let tileOpacity = opacity;
    let glowBoost = 0;
    let glowColor = '#FFFFFF';

    if (isIdle) {
      if (tile.isComponent) {
        // PROBE: gentle floating hover + subtle tilt
        bobY = 2.5 * Math.sin(t * 1.8);
        rot = degToRad(3.0) * Math.sin(t * 1.2);
      } else if (tile.special === 'black_hole') {
        // Special BLACK_HOLE orb: crisp steady spin + subtle pulse
        rot = (elapsed * degToRad(40.0) + phase) % TAU;
        breathe = 1.0 + 0.02 * Math.sin(t * 2.4);
      } else {
        switch (tile.objectId) {
          case 'spiral_galaxy':
          case 'purple_galaxy':
            // GALAXY: 7 deg/s spin + subtle breathe
            rot = (elapsed * degToRad(7.0) + phase) % TAU;
            breathe = 1.0 + 0.025 * Math.sin(t * 1.25);
            break;

          case 'golden_star':
            // SUN: 4 deg/s spin + warm radiant glow pulse
            rot = (elapsed * degToRad(4.0) + phase) % TAU;
            breathe = 1.0 + 0.02 * Math.sin(t * 1.9);
            glowBoost = Math.max(0, 0.14 + 0.12 * Math.sin(t * 2.1));
            glowColor = '#FFB547';
            break;

          case 'ringed_gas_giant':
          case 'blue_planet':
            // GAS_GIANT: gentle ±3.5° sway
            rot = degToRad(3.5) * Math.sin(t * 1.05);
            break;

          case 'planetary_nebula':
          case 'red_planet':
            // NEBULA: breathing scale + soft opacity shimmer
            breathe = 1.0 + 0.03 * Math.sin(t * 1.4);
            tileOpacity = opacity * (0.92 + 0.08 * Math.sin(t * 1.8));
            break;

          case 'green_moon': {
            // MAGNETAR: crisp fast pulse + electromagnetic flicker glow
            breathe = 1.0 + 0.04 * Math.sin(t * 5.2);
            const flicker = 0.94 + 0.06 * Math.sin(t * 9.5);
            tileOpacity = opacity * flicker;
            glowBoost = 0.12 + 0.12 * Math.max(0, Math.sin(t * 9.5));
            glowColor = '#7CE0FF';
            break;
          }

          case 'black_hole':
            // BLACK_HOLE: 40 deg/s rotation + gentle breathe
            rot = (elapsed * degToRad(40.0) + phase) % TAU;
            breathe = 1.0 + 0.02 * Math.sin(t * 2.4);
            break;

          case 'pulsar': {
            // PULSAR: ±5° sway + sharp lighthouse beam flash curve (pow(..., 4))
            rot = degToRad(5.0) * Math.sin(t * 0.9);
            const beam = Math.pow(0.5 + 0.5 * Math.sin(t * 4.0), 4.0);
            glowBoost = 0.06 + 0.34 * beam;
            glowColor = '#A8ECFF';
            breathe = 1.0 + 0.015 * beam;
            break;
          }

          case 'orange_solar':
            // SUPERNOVA REMNANT: subtle calm shimmer
            breathe = 1.0 + 0.025 * Math.sin(t * 1.6);
            tileOpacity = opacity * (0.94 + 0.06 * Math.sin(t * 2.0));
            break;
        }
      }
    }

    const baseFactor =
      tile.objectId === 'spiral_galaxy' ||
      tile.objectId === 'purple_galaxy' ||
      tile.objectId === 'pulsar'
        ? 0.9
        : 0.94;
    const selBoost = isSelectedTile ? 1.12 : 1.0;
    const drawSize = cellSize * baseFactor * scale * breathe * selBoost;
    if (drawSize <= 2) return null;
    const drawCx = cx;
    const drawCy = cy + bobY;
    const x = drawCx - drawSize / 2;
    const y = drawCy - drawSize / 2;

    if (tile.isComponent) {
      const ps = cellSize * 0.88 * scale * selBoost;
      return (
        <Group
          key={`tile_${tile.id}`}
          opacity={tileOpacity}
          transform={[
            { translateX: cx },
            { translateY: drawCy },
            { rotate: rot },
            { translateX: -cx },
            { translateY: -drawCy },
          ]}
        >
          {imgProbe && (
            <SkiaImage
              image={imgProbe}
              x={cx - ps / 2}
              y={drawCy - ps / 2}
              width={ps}
              height={ps}
              fit="contain"
            />
          )}
        </Group>
      );
    }

    if (tile.special === 'black_hole') {
      const bs = drawSize;
      const coreSize = bs * 0.72;
      const grbSize = bs * 0.96;
      const ringR = bs * 0.44;
      const pulseR = ringR * (0.98 + 0.04 * Math.sin(t * 4.5));
      const sparkAngle = -elapsed * degToRad(28.0) + phase;
      const sparks = [0, 1, 2, 3].map((idx) => {
        const a = sparkAngle + (idx * Math.PI) / 2;
        return {
          x: drawCx + Math.cos(a) * ringR,
          y: drawCy + Math.sin(a) * ringR,
          color: idx % 2 === 0 ? '#FFF2D6' : '#8EE4FF',
        };
      });

      return (
        <Group key={`tile_${tile.id}`} opacity={tileOpacity}>
          {/* Distinct violet-magenta singularity aura so it never blends with regular black_hole tiles */}
          <Circle cx={drawCx} cy={drawCy} r={pulseR} color="rgba(168, 108, 245, 0.46)">
            <BlurMask blur={8} style="normal" />
          </Circle>

          {/* Counter-rotating gamma-ray burst backdrop */}
          {imgGRB && (
            <Group
              opacity={0.78}
              transform={[
                { translateX: drawCx },
                { translateY: drawCy },
                { rotate: -rot * 0.35 },
                { translateX: -drawCx },
                { translateY: -drawCy },
              ]}
            >
              <SkiaImage
                image={imgGRB}
                x={drawCx - grbSize / 2}
                y={drawCy - grbSize / 2}
                width={grbSize}
                height={grbSize}
                fit="contain"
              />
            </Group>
          )}

          {/* Rotating singularity core */}
          <Group
            transform={[
              { translateX: drawCx },
              { translateY: drawCy },
              { rotate: rot },
              { translateX: -drawCx },
              { translateY: -drawCy },
            ]}
          >
            {imgBlackHole && (
              <SkiaImage
                image={imgBlackHole}
                x={drawCx - coreSize / 2}
                y={drawCy - coreSize / 2}
                width={coreSize}
                height={coreSize}
                fit="contain"
              />
            )}
          </Group>

          {/* Crisp dual containment rings (style="solid" preserves sharp line + soft glow) */}
          <Circle
            cx={drawCx}
            cy={drawCy}
            r={ringR * 0.86}
            style="stroke"
            strokeWidth={1.4}
            color="rgba(142, 228, 255, 0.88)"
          />
          <Circle
            cx={drawCx}
            cy={drawCy}
            r={ringR}
            style="stroke"
            strokeWidth={2.2}
            color="#F5C968"
          >
            <BlurMask blur={3} style="solid" />
          </Circle>

          {/* 4 orbiting energy nodes */}
          {sparks.map((s, idx) => (
            <Circle key={`bh_sp_${tile.id}_${idx}`} cx={s.x} cy={s.y} r={2.3} color={s.color} />
          ))}
        </Group>
      );
    }

    const spriteKey = OBJECT_SPRITE_KEY[tile.objectId];
    const tex = spriteMap[spriteKey];
    const fallbackColor = GAME_OBJECTS[tile.objectId]?.primaryColor ?? '#6ED4F5';

    return (
      <Group key={`tile_${tile.id}`} opacity={tileOpacity}>
        {/* Modulate-equivalent luminous pulse / beam flash glow */}
        {glowBoost > 0.01 && (
          <Circle cx={drawCx} cy={drawCy} r={drawSize * 0.44} color={glowColor} opacity={glowBoost}>
            <BlurMask blur={9} style="normal" />
          </Circle>
        )}

        {tile.special === 'supernova' && (
          <Circle
            cx={drawCx}
            cy={drawCy}
            r={drawSize * (0.44 + Math.sin(t * 4.2) * 0.04)}
            color="rgba(245, 190, 92, 0.36)"
          >
            <BlurMask blur={7} style="normal" />
          </Circle>
        )}
        {(tile.special === 'rocket_h' || tile.special === 'rocket_v') && (
          <Circle
            cx={drawCx}
            cy={drawCy}
            r={drawSize * (0.42 + Math.sin(t * 4.2) * 0.04)}
            color="rgba(110, 212, 245, 0.38)"
          >
            <BlurMask blur={7} style="normal" />
          </Circle>
        )}

        <Group
          transform={[
            { translateX: drawCx },
            { translateY: drawCy },
            { rotate: rot },
            { translateX: -drawCx },
            { translateY: -drawCy },
          ]}
        >
          {tex ? (
            <SkiaImage image={tex} x={x} y={y} width={drawSize} height={drawSize} fit="contain" />
          ) : (
            <Circle cx={drawCx} cy={drawCy} r={drawSize * 0.3} color={fallbackColor} />
          )}
        </Group>

        {tile.special === 'rocket_h' && (
          <RoundedRect x={x + 4} y={drawCy - 2.5} width={drawSize - 8} height={5} r={2.5} color="rgba(150, 234, 255, 0.92)" />
        )}
        {tile.special === 'rocket_v' && (
          <RoundedRect x={drawCx - 2.5} y={y + 4} width={5} height={drawSize - 8} r={2.5} color="rgba(150, 234, 255, 0.92)" />
        )}
        {tile.special === 'supernova' && (
          <Circle cx={drawCx} cy={drawCy} r={cellSize * 0.42} style="stroke" strokeWidth={2} color="#F8DC88" />
        )}
      </Group>
    );
  };

  const hintGlow = 0.55 + Math.sin(pulsePhase * 4.0) * 0.38;

  return (
    <View
      style={[
        styles.outerFrameWrap,
        { transform: [{ translateX: shakeX }, { translateY: shakeY }] },
      ]}
    >
      {/* Sleek Matte Dark-Slate Glass Frame */}
      <View
        style={[
          styles.frame,
          {
            width: gridPx + framePad * 2,
            height: gridPx + framePad * 2,
            padding: framePad,
          },
          armedBoosterLabel && styles.frameArmed,
        ]}
      >
        <View style={[styles.gridClip, { width: gridPx, height: gridPx }]} {...panResponder.panHandlers}>
          <Canvas style={{ width: gridPx, height: gridPx }} pointerEvents="none">
            <Rect x={0} y={0} width={gridPx} height={gridPx} color="rgba(8, 12, 20, 0.48)" />

            {/* Soft rounded dark-slate gem wells with crisp hairline outline */}
            {board.map((rowArr, r) =>
              rowArr.map((cell, c) => {
                const x = c * cellSize;
                const y = r * cellSize;
                const isSel = selected && selected.row === r && selected.col === c;
                const isHint =
                  hint &&
                  ((hint[0].row === r && hint[0].col === c) || (hint[1].row === r && hint[1].col === c));
                const wr = Math.min(8, cellSize * 0.16);

                return (
                  <Group key={`well_${r}_${c}`}>
                    <RoundedRect
                      x={x + 1.5}
                      y={y + 1.5}
                      width={cellSize - 3}
                      height={cellSize - 3}
                      r={wr}
                      color={(r + c) % 2 === 0 ? COLORS.cellEven : COLORS.cellOdd}
                    />
                    <RoundedRect
                      x={x + 1.5}
                      y={y + 1.5}
                      width={cellSize - 3}
                      height={cellSize - 3}
                      r={wr}
                      style="stroke"
                      strokeWidth={0.9}
                      color="rgba(130, 158, 192, 0.22)"
                    />

                    {/* Ice frost sheen */}
                    {cell.iceLayers > 0 && (
                      <Group>
                        <RoundedRect
                          x={x + 1.5}
                          y={y + 1.5}
                          width={cellSize - 3}
                          height={cellSize - 3}
                          r={wr}
                          color={cell.iceLayers >= 2 ? 'rgba(135, 224, 255, 0.36)' : 'rgba(135, 224, 255, 0.18)'}
                        />
                        <RoundedRect
                          x={x + 1.5}
                          y={y + 1.5}
                          width={cellSize - 3}
                          height={cellSize - 3}
                          r={wr}
                          style="stroke"
                          strokeWidth={cell.iceLayers >= 2 ? 2 : 1.2}
                          color="rgba(200, 244, 255, 0.72)"
                        />
                      </Group>
                    )}

                    {/* Selected cell crisp cyan-white ring */}
                    {isSel && (
                      <RoundedRect
                        x={x + 1.5}
                        y={y + 1.5}
                        width={cellSize - 3}
                        height={cellSize - 3}
                        r={wr}
                        style="stroke"
                        strokeWidth={2}
                        color="#8EE4FF"
                      />
                    )}

                    {/* Warm amber hint brackets matching mockup */}
                    {isHint && (
                      <Group opacity={hintGlow}>
                        <RoundedRect
                          x={x + 1.5}
                          y={y + 1.5}
                          width={cellSize - 3}
                          height={cellSize - 3}
                          r={wr}
                          color="rgba(233, 185, 88, 0.08)"
                        />
                        <RoundedRect
                          x={x + 1.5}
                          y={y + 1.5}
                          width={cellSize - 3}
                          height={cellSize - 3}
                          r={wr}
                          style="stroke"
                          strokeWidth={1.8}
                          color="#E9B958"
                        />
                      </Group>
                    )}

                    {/* Match pop flash tinted by matched object type */}
                    {anim.type === 'clear' && anim.clearedSet.has(keyOf(r, c)) && (
                      <RoundedRect
                        x={x + 1.5}
                        y={y + 1.5}
                        width={cellSize - 3}
                        height={cellSize - 3}
                        r={wr}
                        color={getBlastSpec(cell.tile, cell.asteroidHp > 0, cell.hazardType).flash}
                        opacity={Math.max(0, (1 - anim.progress) * 0.45)}
                      />
                    )}
                  </Group>
                );
              })
            )}

            {/* Layer 2: Hazards & Photorealistic Celestial Sprites */}
            {board.map((rowArr, r) =>
              rowArr.map((cell, c) => {
                const baseCx = (c + 0.5) * cellSize;
                const baseCy = (r + 0.5) * cellSize;

                // Hazards intentionally static at idle so blockers read as solid/heavy
                if (cell.asteroidHp > 0) {
                  const isSelHaz = Boolean(selected && selected.row === r && selected.col === c && anim.type === 'idle');
                  const hs = cellSize * 0.86 * (isSelHaz ? 1.12 : 1.0);
                  const tex = cell.hazardType === 'rogue_planet' ? imgRogue : imgAsteroid;
                  return (
                    <Group key={`haz_${r}_${c}`}>
                      {tex ? (
                        <SkiaImage
                          image={tex}
                          x={baseCx - hs / 2}
                          y={baseCy - hs / 2}
                          width={hs}
                          height={hs}
                          fit="contain"
                        />
                      ) : (
                        <Circle cx={baseCx} cy={baseCy} r={cellSize * 0.34} color="#64748B" />
                      )}
                      {cell.hazardType === 'rogue_planet' && (
                        <Circle cx={baseCx} cy={baseCy} r={hs * 0.45} style="stroke" strokeWidth={1.8} color="rgba(130, 196, 255, 0.55)" />
                      )}
                    </Group>
                  );
                }

                const tile = cell.tile;
                if (!tile) return null;

                let cx = baseCx;
                let cy = baseCy;
                let scale = 1;
                let opacity = 1;
                let extraRot = 0;

                if (anim.type === 'swap') {
                  const isFrom = anim.from.row === r && anim.from.col === c;
                  const isTo = anim.to.row === r && anim.to.col === c;
                  if (isFrom || isTo) {
                    const t = anim.invalid
                      ? Math.sin(anim.progress * Math.PI) * 0.62
                      : easeOutCubic(anim.progress);
                    const other = isFrom ? anim.to : anim.from;
                    cx = baseCx + (other.col - c) * cellSize * t;
                    cy = baseCy + (other.row - r) * cellSize * t;
                    scale = isFrom ? 1.08 : 0.96;
                  }
                }

                if (anim.type === 'clear' && anim.clearedSet.has(keyOf(r, c))) {
                  const spec = getBlastSpec(tile, false);
                  const tx = getTileClearTransform(spec.style, anim.progress);
                  scale = tx.scale;
                  opacity = tx.opacity;
                  extraRot = tx.extraRot;
                }

                if (anim.type === 'fall') {
                  const move = anim.falls.get(tile.id);
                  if (move) {
                    const eased = easeOutBounceMicro(anim.progress);
                    const currentRow = move.fromRow + (move.toRow - move.fromRow) * eased;
                    cy = (currentRow + 0.5) * cellSize;
                  }
                }

                return drawTile(tile, r, c, cx, cy, scale, opacity, extraRot);
              })
            )}

            {/* Layer 3: Relativistic Plasma Beams & Shockwaves */}
            {anim.type === 'clear' &&
              anim.triggeredSpecials.map((sp, i) => {
                const sx = (sp.pos.col + 0.5) * cellSize;
                const sy = (sp.pos.row + 0.5) * cellSize;
                const p = anim.progress;
                const fade = Math.max(0, 1 - p);
                if (sp.power === 'rocket_h') {
                  const beamH = Math.max(2, cellSize * 0.56 * fade);
                  return (
                    <Group key={`fx_rh_${i}`} opacity={fade}>
                      <RoundedRect x={0} y={sy - beamH / 2} width={gridPx} height={beamH} r={beamH / 2} color="#6ED4F5">
                        <BlurMask blur={12} style="normal" />
                      </RoundedRect>
                      <RoundedRect x={0} y={sy - beamH / 7} width={gridPx} height={beamH / 3.5} r={beamH / 6} color="#FFFFFF" />
                    </Group>
                  );
                }
                if (sp.power === 'rocket_v') {
                  const beamW = Math.max(2, cellSize * 0.56 * fade);
                  return (
                    <Group key={`fx_rv_${i}`} opacity={fade}>
                      <RoundedRect x={sx - beamW / 2} y={0} width={beamW} height={gridPx} r={beamW / 2} color="#6ED4F5">
                        <BlurMask blur={12} style="normal" />
                      </RoundedRect>
                      <RoundedRect x={sx - beamW / 7} y={0} width={beamW / 3.5} height={gridPx} r={beamW / 6} color="#FFFFFF" />
                    </Group>
                  );
                }
                if (sp.power === 'supernova') {
                  const rad = cellSize * (0.45 + easeOutCubic(p) * 2.2);
                  return (
                    <Group key={`fx_sn_${i}`} opacity={fade}>
                      <Circle cx={sx} cy={sy} r={rad} color="rgba(233, 185, 88, 0.36)">
                        <BlurMask blur={14} style="normal" />
                      </Circle>
                      <Circle cx={sx} cy={sy} r={rad} style="stroke" strokeWidth={Math.max(2, 7 * fade)} color="#FFF2D6" />
                    </Group>
                  );
                }
                if (sp.power === 'black_hole') {
                  const rad = cellSize * (0.65 + easeOutCubic(p) * 3.2);
                  return (
                    <Group key={`fx_bh_${i}`} opacity={fade}>
                      <Circle cx={sx} cy={sy} r={rad} style="stroke" strokeWidth={Math.max(2, 8 * fade)} color="#B084E8">
                        <BlurMask blur={10} style="normal" />
                      </Circle>
                      <Circle cx={sx} cy={sy} r={rad * 0.7} style="stroke" strokeWidth={Math.max(1.5, 4 * fade)} color="#6ED4F5" />
                    </Group>
                  );
                }
                return null;
              })}

            {/* Per-object custom blast rings (spiral glow, implosion, tilted Saturn ring, nebula puff, EMP) */}
            {clearFx.rings.map((rg, idx) => {
              const circle = rg.filled ? (
                <Circle key={`brg_${idx}`} cx={rg.cx} cy={rg.cy} r={rg.r} color={rg.color} opacity={rg.alpha} />
              ) : (
                <Circle
                  key={`brg_${idx}`}
                  cx={rg.cx}
                  cy={rg.cy}
                  r={rg.r}
                  style="stroke"
                  strokeWidth={rg.strokeWidth}
                  color={rg.color}
                  opacity={rg.alpha}
                />
              );

              if (rg.tiltRad || rg.squashY) {
                return (
                  <Group
                    key={`brg_grp_${idx}`}
                    transform={[
                      { translateX: rg.cx },
                      { translateY: rg.cy },
                      { rotate: rg.tiltRad ?? 0 },
                      { scaleY: rg.squashY ?? 1 },
                      { translateX: -rg.cx },
                      { translateY: -rg.cy },
                    ]}
                  >
                    {circle}
                  </Group>
                );
              }
              return circle;
            })}

            {/* Per-object custom beams (pulsar relativistic jets, golden star flare spikes) */}
            {clearFx.beams.map((bm, idx) => (
              <Group
                key={`bbm_${idx}`}
                opacity={bm.alpha}
                transform={[
                  { translateX: bm.cx },
                  { translateY: bm.cy },
                  { rotate: bm.angleRad },
                  { translateX: -bm.cx },
                  { translateY: -bm.cy },
                ]}
              >
                <RoundedRect
                  x={bm.cx - bm.length / 2}
                  y={bm.cy - bm.thickness / 2}
                  width={bm.length}
                  height={bm.thickness}
                  r={bm.thickness / 2}
                  color={bm.color}
                />
              </Group>
            ))}

            {clearFx.particles.map((pt, idx) => (
              <Circle key={`pt_${idx}`} cx={pt.x} cy={pt.y} r={pt.r} color={pt.color} opacity={pt.alpha} />
            ))}
          </Canvas>

          {popups.map((pop) => (
            <Animated.View
              key={pop.id}
              entering={ZoomIn.duration(160)}
              pointerEvents="none"
              style={[
                styles.popup,
                {
                  left: Math.max(8, Math.min(gridPx - 104, (pop.col + 0.5) * cellSize - 50)),
                  top: Math.max(4, (pop.row + 0.25) * cellSize - 22),
                },
              ]}
            >
              <Text style={[styles.popupText, { color: pop.color }]}>{pop.text}</Text>
            </Animated.View>
          ))}
        </View>
      </View>

      {bannerText && (
        <Animated.View entering={ZoomIn.duration(180)} style={styles.banner} pointerEvents="none">
          <Text style={styles.bannerText}>{bannerText}</Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  outerFrameWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  frame: {
    borderRadius: RADII.lg,
    backgroundColor: COLORS.boardFrame,
    borderWidth: 1.2,
    borderColor: COLORS.boardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 14,
  },
  frameArmed: {
    borderColor: COLORS.gold,
    shadowColor: COLORS.gold,
    shadowOpacity: 0.45,
  },
  gridClip: {
    borderRadius: RADII.md,
    overflow: 'hidden',
    position: 'relative',
  },
  popup: {
    position: 'absolute',
    width: 100,
    alignItems: 'center',
  },
  popupText: {
    fontSize: 22,
    fontWeight: '800',
    textShadowColor: 'rgba(0, 0, 0, 0.95)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  banner: {
    position: 'absolute',
    paddingHorizontal: 24,
    paddingVertical: 9,
    borderRadius: RADII.md,
    backgroundColor: 'rgba(14, 20, 34, 0.88)',
    borderWidth: 1.2,
    borderColor: 'rgba(233, 185, 88, 0.78)',
    shadowColor: '#E9B958',
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 18,
  },
  bannerText: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: 2,
    textShadowColor: 'rgba(233, 185, 88, 0.75)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
});
