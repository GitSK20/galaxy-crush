import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Canvas, Circle, Group, LinearGradient, Oval, Path, RadialGradient, Skia, vec } from '@shopify/react-native-skia';
import { CellState } from '../../types/game';
import { GAME_OBJECTS } from '../../data/gameObjects';

interface Props {
  cell: CellState;
  size: number;
  selected?: boolean;
  hinted?: boolean;
}

function buildStarPath(cx: number, cy: number, spikes: number, outerR: number, innerR: number) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  const parts: string[] = [`M ${(cx).toFixed(2)} ${(cy - outerR).toFixed(2)}`];
  for (let i = 0; i < spikes; i++) {
    parts.push(`L ${(cx + Math.cos(rot) * outerR).toFixed(2)} ${(cy + Math.sin(rot) * outerR).toFixed(2)}`);
    rot += step;
    parts.push(`L ${(cx + Math.cos(rot) * innerR).toFixed(2)} ${(cy + Math.sin(rot) * innerR).toFixed(2)}`);
    rot += step;
  }
  parts.push('Z');
  return Skia.Path.MakeFromSVGString(parts.join(' '))!;
}

export const GameTile = React.memo(function GameTile({ cell, size, selected = false, hinted = false }: Props) {
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.34;
  const tile = cell.tile;

  const renderObject = () => {
    if (cell.asteroidHp > 0) {
      return (
        <Group>
          <Circle cx={cx} cy={cy} r={r * 1.05}>
            <RadialGradient
              c={vec(cx - r * 0.3, cy - r * 0.3)}
              r={r * 1.5}
              colors={cell.asteroidHp >= 2 ? ['#CBD5E1', '#64748B', '#1E293B'] : ['#D6D3D1', '#78716C', '#292524']}
            />
          </Circle>
          <Circle cx={cx - r * 0.28} cy={cy - r * 0.2} r={r * 0.2} color="rgba(15,23,42,0.45)" />
          <Circle cx={cx + r * 0.32} cy={cy + r * 0.22} r={r * 0.16} color="rgba(15,23,42,0.4)" />
          <Circle cx={cx + r * 0.18} cy={cy - r * 0.34} r={r * 0.11} color="rgba(255,255,255,0.22)" />
        </Group>
      );
    }

    if (!tile) return null;

    // Spaceship component collectible
    if (tile.isComponent) {
      return (
        <Group>
          <Circle cx={cx} cy={cy} r={r * 1.08} color="rgba(56, 232, 255, 0.22)" />
          <Circle cx={cx} cy={cy} r={r * 0.9}>
            <RadialGradient c={vec(cx - r * 0.2, cy - r * 0.2)} r={r * 1.2} colors={['#FFFFFF', '#38E8FF', '#1D4ED8']} />
          </Circle>
        </Group>
      );
    }

    // Black Hole special orb
    if (tile.special === 'black_hole') {
      return (
        <Group>
          <Oval x={cx - r * 1.22} y={cy - r * 0.42} width={r * 2.44} height={r * 0.84} color="rgba(192,132,252,0.75)" />
          <Oval x={cx - r * 1.1} y={cy - r * 0.32} width={r * 2.2} height={r * 0.64} color="rgba(56,232,255,0.7)" />
          <Circle cx={cx} cy={cy} r={r * 0.72} color="#05030C" />
          <Circle cx={cx} cy={cy} r={r * 0.76} style="stroke" strokeWidth={2.5} color="#FFE899" />
          <Circle cx={cx - r * 0.2} cy={cy - r * 0.22} r={r * 0.16} color="rgba(255,255,255,0.55)" />
        </Group>
      );
    }

    const cfg = GAME_OBJECTS[tile.objectId];

    switch (cfg.shape) {
      case 'ringed_planet':
        return (
          <Group>
            <Oval x={cx - r * 1.22} y={cy - r * 0.28} width={r * 2.44} height={r * 0.56} style="stroke" strokeWidth={r * 0.24} color={cfg.accentColor} />
            <Circle cx={cx} cy={cy} r={r * 0.82}>
              <RadialGradient c={vec(cx - r * 0.28, cy - r * 0.3)} r={r * 1.2} colors={[cfg.lightColor, cfg.primaryColor, cfg.darkColor]} />
            </Circle>
            <Circle cx={cx - r * 0.22} cy={cy - r * 0.24} r={r * 0.18} color="rgba(255,255,255,0.55)" />
          </Group>
        );
      case 'crater_planet':
        return (
          <Group>
            <Circle cx={cx} cy={cy} r={r * 0.94}>
              <RadialGradient c={vec(cx - r * 0.3, cy - r * 0.3)} r={r * 1.35} colors={[cfg.lightColor, cfg.primaryColor, cfg.darkColor]} />
            </Circle>
            <Circle cx={cx + r * 0.26} cy={cy + r * 0.22} r={r * 0.22} color="rgba(120,10,40,0.34)" />
            <Circle cx={cx - r * 0.32} cy={cy + r * 0.16} r={r * 0.14} color="rgba(120,10,40,0.28)" />
            <Circle cx={cx - r * 0.26} cy={cy - r * 0.32} r={r * 0.2} color="rgba(255,255,255,0.52)" />
          </Group>
        );
      case 'star': {
        const starPath = buildStarPath(cx, cy, 5, r * 1.12, r * 0.5);
        return (
          <Group>
            <Path path={starPath}>
              <RadialGradient c={vec(cx - r * 0.15, cy - r * 0.2)} r={r * 1.25} colors={['#FFFFFF', cfg.lightColor, cfg.primaryColor, cfg.darkColor]} />
            </Path>
            <Path path={starPath} style="stroke" strokeWidth={1.6} color="rgba(255,250,210,0.9)" />
          </Group>
        );
      }
      case 'spiral_galaxy':
        return (
          <Group>
            <Circle cx={cx} cy={cy} r={r * 0.96}>
              <RadialGradient c={vec(cx, cy)} r={r * 1.05} colors={['#FFFFFF', cfg.accentColor, cfg.primaryColor, cfg.darkColor]} />
            </Circle>
            <Oval x={cx - r * 0.85} y={cy - r * 0.35} width={r * 1.7} height={r * 0.7} style="stroke" strokeWidth={r * 0.18} color="rgba(255,255,255,0.55)" />
            <Circle cx={cx} cy={cy} r={r * 0.24} color="#FFFFFF" />
          </Group>
        );
      case 'alien_moon':
        return (
          <Group>
            <Circle cx={cx} cy={cy} r={r * 0.94}>
              <RadialGradient c={vec(cx - r * 0.28, cy - r * 0.3)} r={r * 1.32} colors={[cfg.lightColor, cfg.primaryColor, cfg.darkColor]} />
            </Circle>
            <Circle cx={cx - r * 0.24} cy={cy - r * 0.08} r={r * 0.16} color="#064E3B" />
            <Circle cx={cx + r * 0.24} cy={cy - r * 0.08} r={r * 0.16} color="#064E3B" />
            <Circle cx={cx - r * 0.2} cy={cy - r * 0.12} r={r * 0.06} color="#FFFFFF" />
            <Circle cx={cx + r * 0.28} cy={cy - r * 0.12} r={r * 0.06} color="#FFFFFF" />
            <Oval x={cx - r * 0.2} y={cy + r * 0.18} width={r * 0.4} height={r * 0.16} color="#064E3B" />
          </Group>
        );
      default:
        return (
          <Group>
            <Circle cx={cx} cy={cy} r={r * 1.05} color="rgba(255,160,40,0.34)" />
            <Circle cx={cx} cy={cy} r={r * 0.88}>
              <LinearGradient start={vec(cx - r, cy - r)} end={vec(cx + r, cy + r)} colors={[cfg.accentColor, cfg.primaryColor, cfg.darkColor]} />
            </Circle>
            <Circle cx={cx - r * 0.24} cy={cy - r * 0.24} r={r * 0.22} color="rgba(255,255,255,0.65)" />
          </Group>
        );
    }
  };

  return (
    <View
      style={[
        styles.tileBox,
        { width: size, height: size },
        cell.iceLayers > 0 && (cell.iceLayers >= 2 ? styles.iceThick : styles.iceThin),
        selected && styles.selected,
        hinted && styles.hinted,
      ]}
    >
      <Canvas style={{ width: size, height: size }}>{renderObject()}</Canvas>

      {/* Asteroid HP badge */}
      {cell.asteroidHp >= 2 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{cell.asteroidHp}</Text>
        </View>
      )}

      {/* Spaceship component emoji overlay */}
      {tile?.isComponent && (
        <View style={styles.overlayCenter} pointerEvents="none">
          <Text style={{ fontSize: size * 0.42 }}>🛸</Text>
        </View>
      )}

      {/* Special power indicators */}
      {tile?.special === 'rocket_h' && (
        <View style={styles.rocketPillH} pointerEvents="none">
          <Text style={styles.specialGlyph}>↔</Text>
        </View>
      )}
      {tile?.special === 'rocket_v' && (
        <View style={styles.rocketPillV} pointerEvents="none">
          <Text style={styles.specialGlyph}>↕</Text>
        </View>
      )}
      {tile?.special === 'supernova' && (
        <View style={[styles.supernovaRing, { width: size * 0.88, height: size * 0.88, borderRadius: size }]} pointerEvents="none" />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  tileBox: {
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  iceThin: {
    backgroundColor: 'rgba(139, 233, 255, 0.34)',
    borderWidth: 1.5,
    borderColor: 'rgba(200, 248, 255, 0.72)',
  },
  iceThick: {
    backgroundColor: 'rgba(56, 189, 248, 0.56)',
    borderWidth: 2.5,
    borderColor: '#E0F9FF',
  },
  selected: {
    borderWidth: 2.5,
    borderColor: '#36E5FF',
    backgroundColor: 'rgba(54, 229, 255, 0.2)',
    transform: [{ scale: 1.08 }],
  },
  hinted: {
    borderWidth: 2,
    borderColor: '#FFD447',
    backgroundColor: 'rgba(255, 212, 71, 0.18)',
  },
  overlayCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '800',
  },
  rocketPillH: {
    position: 'absolute',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  rocketPillV: {
    position: 'absolute',
    paddingHorizontal: 4,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  specialGlyph: {
    color: '#0B3A75',
    fontSize: 13,
    fontWeight: '900',
  },
  supernovaRing: {
    position: 'absolute',
    borderWidth: 2.5,
    borderColor: '#FFF3B0',
    borderStyle: 'dashed',
  },
});
