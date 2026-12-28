import React from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { RootStackParamList } from '../../types/game';
import { SpaceBackground } from '../../components/SpaceBackground/SpaceBackground';
import { GlossyButton } from '../../components/ui/GlossyButton';
import { SpaceIcon } from '../../components/ui/SpaceIcon';
import { EXTRA_MOVES_COST } from '../../services/storageService';
import { useProgress } from '../../hooks/useProgress';
import { audioService } from '../../services/audioService';
import { COLORS, RADII } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'LevelFailed'>;

export function LevelFailedScreen({ navigation, route }: Props) {
  const { levelId, score, targetSummary } = route.params;
  const { progress, spendCoinsForMoves } = useProgress();

  const handleContinueWithCoins = () => {
    if (progress.coins < EXTRA_MOVES_COST) {
      Alert.alert('Not Enough Coins', `You need ${EXTRA_MOVES_COST} coins to retry with bonus energy.`);
      return;
    }
    if (spendCoinsForMoves()) {
      audioService.play('star');
      navigation.replace('Game', { levelId });
    }
  };

  return (
    <SpaceBackground variant="home">
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <Animated.View entering={ZoomIn.springify().damping(14)} style={styles.card}>
          <Text style={styles.kicker}>LEVEL {levelId}</Text>
          <Text style={styles.title}>OUT OF MOVES</Text>

          <View style={styles.iconWrap}>
            <SpaceIcon name="comet" size={68} />
          </View>

          <View style={styles.scoreBox}>
            <Text style={styles.scoreLabel}>FINAL SCORE</Text>
            <Text style={styles.scoreVal}>{score.toLocaleString()}</Text>
            <Text style={styles.summary}>{targetSummary}</Text>
          </View>

          <GlossyButton
            label="RETRY LEVEL"
            variant="green"
            height={56}
            depth={6}
            fontSize={18}
            leftIcon={<SpaceIcon name="play" size={18} />}
            onPress={() => {
              audioService.play('button');
              navigation.replace('Game', { levelId });
            }}
            style={{ width: '100%' }}
          />

          <GlossyButton
            label={`EXTRA TRY (${EXTRA_MOVES_COST})`}
            variant="gold"
            height={50}
            depth={5}
            fontSize={15}
            leftIcon={<SpaceIcon name="coin" size={20} />}
            onPress={handleContinueWithCoins}
            style={{ width: '100%', marginTop: 10 }}
          />

          <GlossyButton
            label="HOME"
            variant="dark"
            height={46}
            depth={4}
            fontSize={14}
            onPress={() => {
              audioService.play('button');
              navigation.navigate('Home');
            }}
            style={{ width: '100%', marginTop: 10 }}
          />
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
    borderRadius: RADII.xxl,
    padding: 26,
    backgroundColor: 'rgba(30, 20, 62, 0.94)',
    borderWidth: 3,
    borderColor: COLORS.red,
    alignItems: 'center',
    shadowColor: COLORS.red,
    shadowOpacity: 0.35,
    shadowRadius: 22,
    elevation: 20,
  },
  kicker: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.8,
  },
  title: {
    color: '#FF9EB5',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginTop: 4,
  },
  iconWrap: {
    marginVertical: 14,
  },
  scoreBox: {
    width: '100%',
    padding: 14,
    borderRadius: RADII.lg,
    backgroundColor: 'rgba(8, 12, 34, 0.65)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 110, 140, 0.3)',
    alignItems: 'center',
    marginBottom: 16,
  },
  scoreLabel: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  scoreVal: {
    color: COLORS.gold,
    fontSize: 26,
    fontWeight: '900',
    marginVertical: 2,
  },
  summary: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
  },
});
