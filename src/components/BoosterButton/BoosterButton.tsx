import React from 'react';
import { Image, ImageSourcePropType, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII } from '../../theme';
import { SpaceIcon, SpaceIconName } from '../ui/SpaceIcon';

interface Props {
  iconName?: SpaceIconName;
  imageSource?: ImageSourcePropType;
  label: string;
  count: number;
  active?: boolean;
  cost: number;
  onPress: () => void;
}

export function BoosterButton({
  iconName,
  imageSource,
  label,
  count,
  active = false,
  cost,
  onPress,
}: Props) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.wrap,
        pressed && { opacity: 0.82, transform: [{ scale: 0.96 }] },
      ]}
    >
      <View style={[styles.card, active && styles.cardActive]}>
        {imageSource ? (
          <Image source={imageSource} style={styles.sprite} resizeMode="contain" />
        ) : iconName ? (
          <SpaceIcon name={iconName} size={36} />
        ) : null}
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
      </View>

      {/* Gold coin cost pill OR bright pink owned count badge */}
      {count > 0 ? (
        <View style={styles.ownedBadge}>
          <Text style={styles.ownedText}>{count}</Text>
        </View>
      ) : (
        <View style={styles.costPill}>
          <SpaceIcon name="coin" size={14} />
          <Text style={styles.costText}>{cost}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    height: 82,
    position: 'relative',
  },
  card: {
    flex: 1,
    borderRadius: RADII.md,
    backgroundColor: COLORS.panelBg,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 6,
    paddingBottom: 8,
    gap: 2,
  },
  cardActive: {
    borderColor: COLORS.gold,
    backgroundColor: 'rgba(38, 42, 62, 0.92)',
    shadowColor: COLORS.gold,
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 10,
  },
  sprite: {
    width: 48,
    height: 44,
  },
  label: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#E6EEF8',
    letterSpacing: 0.5,
  },
  costPill: {
    position: 'absolute',
    top: -10,
    right: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    backgroundColor: '#C98924',
    borderWidth: 1,
    borderColor: '#FFE8A3',
    elevation: 8,
  },
  costText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  ownedBadge: {
    position: 'absolute',
    top: -10,
    right: 4,
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#EC4899',
    borderWidth: 1.5,
    borderColor: '#FFD6EA',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    elevation: 8,
  },
  ownedText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
});
