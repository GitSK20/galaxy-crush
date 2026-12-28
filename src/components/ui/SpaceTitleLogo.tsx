import React, { useEffect } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { CELESTIAL_SPRITES } from '../../data/celestialAssets';
import { COLORS } from '../../theme';

interface Props {
  compact?: boolean;
  showPlanets?: boolean;
}

export function SpaceTitleLogo({ compact = false, showPlanets = true }: Props) {
  const glow = useSharedValue(0);

  useEffect(() => {
    glow.value = withRepeat(withTiming(1, { duration: 3000, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [glow]);

  const orbStyle = useAnimatedStyle(() => ({
    opacity: 0.9 + glow.value * 0.1,
    transform: [{ scale: 1 + glow.value * 0.03 }],
  }));

  const topSize = compact ? 36 : 44;
  const botSize = compact ? 42 : 52;

  return (
    <View style={styles.wrap}>
      {showPlanets && (
        <Animated.View style={[styles.crestRow, orbStyle]} pointerEvents="none">
          <Image
            source={CELESTIAL_SPRITES.pulsar}
            style={{ width: compact ? 38 : 48, height: compact ? 38 : 48 }}
            resizeMode="contain"
          />
          <Image
            source={CELESTIAL_SPRITES.sun_orb}
            style={{ width: compact ? 64 : 84, height: compact ? 64 : 84 }}
            resizeMode="contain"
          />
          <Image
            source={CELESTIAL_SPRITES.ringed_gas_giant}
            style={{ width: compact ? 42 : 52, height: compact ? 42 : 52 }}
            resizeMode="contain"
          />
        </Animated.View>
      )}

      <Text style={[styles.topMain, { fontSize: topSize, lineHeight: topSize + 4 }]}>GALAXY</Text>
      <Text style={[styles.botMain, { fontSize: botSize, lineHeight: botSize + 2 }]}>CRUSH</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  crestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 4,
  },
  topMain: {
    fontWeight: '800',
    letterSpacing: 7,
    color: '#F4F8FF',
  },
  botMain: {
    fontWeight: '900',
    letterSpacing: 9,
    color: COLORS.gold,
    textShadowColor: 'rgba(233, 185, 88, 0.35)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 16,
  },
});
