import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { BounceIn, ZoomIn } from 'react-native-reanimated';
import { RootStackParamList } from '../../types/game';
import { SpaceBackground } from '../../components/SpaceBackground/SpaceBackground';
import { SpaceIcon } from '../../components/ui/SpaceIcon';
import { LEVELS } from '../../data/levels';
import { audioService } from '../../services/audioService';
import { COLORS, RADII } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'LevelComplete'>;

export function LevelCompleteScreen({ navigation, route }: Props) {
  const { levelId, score, stars, deltaStars, coinsEarned, bonusCoins } = route.params;
  const hasNext = LEVELS.some((l) => l.id === levelId + 1);

  return (
    <SpaceBackground variant="home">
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <Animated.View entering={ZoomIn.springify().damping(15)} style={styles.card}>
          <Text style={styles.kicker}>LEVEL {levelId} COMPLETE</Text>
          <Text style={styles.title}>VICTORY</Text>

          <View style={styles.starsRow}>
            {[1, 2, 3].map((n) => (
              <Animated.View
                key={n}
                entering={BounceIn.delay(120 * n).duration(480)}
                style={n === 2 ? { transform: [{ translateY: -8 }] } : undefined}
              >
                <SpaceIcon name="star" size={n === 2 ? 58 : 48} dim={n > stars} />
              </Animated.View>
            ))}
          </View>

          <View style={[styles.deltaPill, deltaStars > 0 ? styles.deltaLit : styles.deltaMuted]}>
            <Text style={[styles.deltaText, deltaStars > 0 ? { color: COLORS.gold } : { color: COLORS.textSecondary }]}>
              {deltaStars > 0
                ? `+${deltaStars} ★ ADDED TO OBSERVATORY HUB`
                : 'NO NEW STARS (BEST ALREADY EARNED)'}
            </Text>
          </View>

          <View style={styles.statsBox}>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>SCORE</Text>
              <Text style={styles.statVal}>{score.toLocaleString()}</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>COINS</Text>
              <View style={styles.rewardInline}>
                <SpaceIcon name="coin" size={18} />
                <Text style={[styles.statVal, { color: COLORS.emerald }]}>
                  +{coinsEarned + bonusCoins}
                </Text>
              </View>
            </View>
          </View>

          {bonusCoins > 0 && (
            <Text style={styles.bonusNote}>Includes +{bonusCoins} 3-Star Bonus</Text>
          )}

          {/* Primary Return to Hub button so players see glowing BUILD chip immediately */}
          <Pressable
            onPress={() => {
              audioService.play('button');
              navigation.navigate('Home');
            }}
            style={({ pressed }) => [styles.amberWrap, pressed && { opacity: 0.85 }]}
          >
            <LinearGradient colors={['#E9B958', '#B87B1E']} style={styles.amberBtn}>
              <Text style={styles.amberText}>
                {deltaStars > 0 ? 'BUILD IN HUB' : 'OBSERVATORY HUB'}
              </Text>
            </LinearGradient>
          </Pressable>

          <View style={styles.subRow}>
            {hasNext && (
              <Pressable
                style={({ pressed }) => [styles.subBtn, pressed && { opacity: 0.8 }]}
                onPress={() => {
                  audioService.play('button');
                  navigation.replace('Game', { levelId: levelId + 1 });
                }}
              >
                <Text style={styles.subText}>NEXT LEVEL</Text>
              </Pressable>
            )}
            <Pressable
              style={({ pressed }) => [styles.subBtn, pressed && { opacity: 0.8 }]}
              onPress={() => {
                audioService.play('button');
                navigation.replace('Game', { levelId });
              }}
            >
              <Text style={styles.subText}>REPLAY</Text>
            </Pressable>
          </View>
        </Animated.View>
      </SafeAreaView>
    </SpaceBackground>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: RADII.lg,
    padding: 24,
    backgroundColor: 'rgba(14, 20, 32, 0.94)',
    borderWidth: 1.2,
    borderColor: COLORS.panelBorderGold,
    alignItems: 'center',
  },
  kicker: {
    color: COLORS.cyan,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2,
  },
  title: {
    color: '#F4F8FF',
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: 3,
    marginTop: 4,
  },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 14,
  },
  deltaPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    marginBottom: 14,
  },
  deltaLit: {
    backgroundColor: 'rgba(233, 185, 88, 0.14)',
    borderColor: 'rgba(233, 185, 88, 0.6)',
  },
  deltaMuted: {
    backgroundColor: 'rgba(18, 26, 40, 0.72)',
    borderColor: COLORS.panelBorder,
  },
  deltaText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  statsBox: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  statItem: {
    flex: 1,
    padding: 12,
    borderRadius: RADII.md,
    backgroundColor: 'rgba(9, 13, 22, 0.85)',
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
  },
  statLabel: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  rewardInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  statVal: {
    color: COLORS.gold,
    fontSize: 21,
    fontWeight: '800',
  },
  bonusNote: {
    color: COLORS.emerald,
    fontSize: 11.5,
    fontWeight: '700',
    marginBottom: 10,
  },
  amberWrap: {
    width: '100%',
    marginTop: 8,
    borderRadius: RADII.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#FFE8A3',
  },
  amberBtn: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  amberText: {
    color: '#1A1104',
    fontSize: 15.5,
    fontWeight: '900',
    letterSpacing: 1.6,
  },
  subRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  subBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADII.md,
    backgroundColor: COLORS.panelBg,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
  },
  subText: {
    color: '#F4F8FF',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
});
