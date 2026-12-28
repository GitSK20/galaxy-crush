import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LevelConfig } from '../../types/game';
import { getObjectSprite } from '../../data/celestialAssets';
import { COLORS, RADII } from '../../theme';
import { SpaceIcon } from '../ui/SpaceIcon';

interface Props {
  level: LevelConfig;
  unlocked: boolean;
  isCurrent: boolean;
  stars: number;
  onPress: () => void;
}

export function LevelCard({ level, unlocked, isCurrent, stars, onPress }: Props) {
  const previewObj = level.availableObjects[0];

  return (
    <Pressable
      disabled={!unlocked}
      onPress={onPress}
      style={({ pressed }) => [
        styles.wrap,
        isCurrent && styles.currentWrap,
        !unlocked && styles.lockedWrap,
        pressed && unlocked && { opacity: 0.85, transform: [{ scale: 0.985 }] },
      ]}
    >
      <View style={[styles.orb, isCurrent && styles.orbCurrent]}>
        {unlocked && previewObj && (
          <Image source={getObjectSprite(previewObj)} style={styles.orbImg} resizeMode="contain" />
        )}
        {unlocked ? (
          <Text style={styles.num}>{level.id}</Text>
        ) : (
          <SpaceIcon name="lock" size={20} />
        )}
      </View>

      <View style={styles.meta}>
        <Text style={[styles.name, isCurrent && { color: COLORS.gold }]} numberOfLines={1}>
          {level.sector ? `${level.name} · Lvl ${level.id}` : level.name}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {unlocked ? `${level.moves} moves · ${level.subtitle}` : 'Complete previous level'}
        </Text>
        <View style={styles.starsRow}>
          {[1, 2, 3].map((n) => (
            <SpaceIcon key={n} name="star" size={14} dim={n > stars} />
          ))}
        </View>
      </View>

      {isCurrent && (
        <View style={styles.playBadge}>
          <SpaceIcon name="play" size={14} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 11,
    borderRadius: RADII.md,
    backgroundColor: COLORS.panelBg,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
  },
  currentWrap: {
    borderColor: COLORS.panelBorderGold,
    backgroundColor: 'rgba(28, 36, 52, 0.9)',
  },
  lockedWrap: {
    opacity: 0.5,
  },
  orb: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(10, 15, 25, 0.92)',
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  orbCurrent: {
    borderColor: COLORS.gold,
  },
  orbImg: {
    position: 'absolute',
    width: 44,
    height: 44,
    opacity: 0.42,
  },
  num: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  meta: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  sub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
    marginTop: 2,
  },
  playBadge: {
    width: 34,
    height: 34,
    borderRadius: RADII.sm,
    backgroundColor: '#2572C8',
    borderWidth: 1,
    borderColor: '#7CC6FF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 2,
  },
});
