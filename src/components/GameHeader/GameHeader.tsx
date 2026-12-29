import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ObjectiveProgress } from '../../game/levelManager';
import { CELESTIAL_SPRITES, getHazardSprite, getObjectSprite } from '../../data/celestialAssets';
import { COLORS, RADII } from '../../theme';
import { SpaceIcon } from '../ui/SpaceIcon';

interface Props {
  levelId: number;
  sector?: string;
  score: number;
  moves: number;
  objectives: ObjectiveProgress[];
  starThresholds: [number, number, number];
  onPause: () => void;
  onOpenSettings?: () => void;
}

function ObjectiveThumb({ obj }: { obj: ObjectiveProgress }) {
  if (obj.type === 'clear_object' && obj.objectId) {
    return <Image source={getObjectSprite(obj.objectId)} style={styles.objImg} resizeMode="contain" />;
  }
  if (obj.type === 'collect_stars') {
    return <Image source={CELESTIAL_SPRITES.sun_orb} style={styles.objImg} resizeMode="contain" />;
  }
  if (obj.type === 'destroy_asteroids') {
    const isRogue = obj.id.includes('rogue') || obj.label.toLowerCase().includes('rogue');
    return (
      <Image
        source={getHazardSprite(isRogue ? 'rogue_planet' : 'asteroid')}
        style={styles.objImg}
        resizeMode="contain"
      />
    );
  }
  if (obj.type === 'collect_components') {
    return <Image source={CELESTIAL_SPRITES.deep_space_probe} style={styles.objImg} resizeMode="contain" />;
  }
  if (obj.type === 'break_ice') {
    return <SpaceIcon name="ice" size={22} />;
  }
  return <SpaceIcon name="trophy" size={22} />;
}

export function GameHeader({
  levelId,
  sector,
  score,
  moves,
  objectives,
  starThresholds,
  onPause,
  onOpenSettings,
}: Props) {
  const maxThreshold = starThresholds[2];
  const pct = Math.min(100, (score / maxThreshold) * 100);
  const lowMoves = moves <= 5;

  return (
    <View style={styles.wrap}>
      {/* Row 1: LEVEL / SCORE | MOVES | PAUSE */}
      <View style={styles.topRow}>
        <View style={styles.levelCard}>
          <View style={styles.levelTitleRow}>
            <Text style={styles.levelText} numberOfLines={1}>
              LEVEL {levelId}
            </Text>
            {sector ? (
              <Text style={styles.sectorText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>
                · {sector.toUpperCase()}
              </Text>
            ) : null}
          </View>
          <Text style={styles.scoreText} numberOfLines={1}>
            SCORE: <Text style={styles.scoreNum}>{score.toLocaleString()}</Text>
          </Text>
        </View>

        <View style={[styles.movesCard, lowMoves && styles.movesCardLow]}>
          <Text style={[styles.movesLabel, lowMoves && { color: '#FFA2B0' }]}>MOVES</Text>
          <Text style={[styles.movesVal, lowMoves && { color: '#FF7085' }]}>{moves}</Text>
        </View>

        <Pressable
          style={({ pressed }) => [styles.pauseBtn, pressed && { opacity: 0.72, transform: [{ scale: 0.94 }] }]}
          onPress={onPause}
        >
          <SpaceIcon name="pause" size={22} />
        </Pressable>
      </View>

      {/* Row 2: Sleek 3-Star Progress Bar + Settings Gear */}
      <View style={styles.progressRow}>
        <View style={styles.barWrap}>
          <View style={styles.barTrack}>
            <LinearGradient
              colors={['#6ED4F5', '#E9B958']}
              style={[styles.barFill, { width: `${pct}%` }]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
            />
          </View>
          {starThresholds.map((th, idx) => {
            const leftPct = Math.min(95, Math.max(20, (th / maxThreshold) * 100));
            const lit = score >= th;
            return (
              <View key={`st_${idx}`} style={[styles.milestoneStar, { left: `${leftPct}%` }]}>
                <SpaceIcon name="star" size={22} dim={!lit} />
              </View>
            );
          })}
        </View>

        <Pressable
          style={({ pressed }) => [styles.gearBtn, pressed && { opacity: 0.7 }]}
          onPress={onOpenSettings ?? onPause}
          hitSlop={8}
        >
          <SpaceIcon name="settings" size={22} />
        </Pressable>
      </View>

      {/* Row 3: Centered Gold-Rimmed Objective Pill(s) */}
      <View style={styles.objRow}>
        {objectives.map((obj) => (
          <View key={obj.id} style={[styles.objPill, obj.completed && styles.objDone]}>
            <ObjectiveThumb obj={obj} />
            {obj.completed ? (
              <SpaceIcon name="check" size={18} />
            ) : (
              <Text style={styles.objCount}>{obj.remaining}</Text>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    paddingHorizontal: 14,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  levelCard: {
    flex: 1,
    height: 62,
    borderRadius: RADII.md,
    backgroundColor: COLORS.panelBg,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    paddingHorizontal: 15,
    justifyContent: 'center',
  },
  levelTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  levelText: {
    color: '#F4F8FF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  sectorText: {
    flexShrink: 1,
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  scoreText: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    fontWeight: '600',
    marginTop: 1,
    letterSpacing: 0.4,
  },
  scoreNum: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  movesCard: {
    width: 78,
    height: 62,
    borderRadius: RADII.md,
    backgroundColor: COLORS.panelBg,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  movesCardLow: {
    borderColor: '#FF6076',
    backgroundColor: 'rgba(46, 16, 28, 0.88)',
  },
  movesLabel: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  movesVal: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
    lineHeight: 30,
  },
  pauseBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.panelBg,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  barWrap: {
    flex: 1,
    position: 'relative',
    height: 24,
    justifyContent: 'center',
  },
  barTrack: {
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(18, 26, 42, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.34)',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 5,
  },
  milestoneStar: {
    position: 'absolute',
    marginLeft: -11,
    top: 1,
  },
  gearBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.88,
  },
  objRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  objPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(18, 24, 38, 0.88)',
    borderWidth: 1.5,
    borderColor: COLORS.panelBorderGold,
  },
  objDone: {
    borderColor: COLORS.emerald,
    backgroundColor: 'rgba(16, 48, 38, 0.85)',
  },
  objImg: {
    width: 26,
    height: 26,
  },
  objCount: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
  },
});
