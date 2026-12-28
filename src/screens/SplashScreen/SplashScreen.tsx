import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { RootStackParamList } from '../../types/game';
import { SpaceBackground } from '../../components/SpaceBackground/SpaceBackground';
import { SpaceTitleLogo } from '../../components/ui/SpaceTitleLogo';
import { useProgress } from '../../hooks/useProgress';
import { COLORS } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Splash'>;

export function SplashScreen({ navigation }: Props) {
  const { loaded } = useProgress();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(1, { duration: 1550, easing: Easing.out(Easing.cubic) });
  }, [progress]);

  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => {
      navigation.replace('Home');
    }, 1600);
    return () => clearTimeout(t);
  }, [loaded, navigation]);

  const barStyle = useAnimatedStyle(() => ({
    width: `${Math.round(progress.value * 100)}%`,
  }));

  return (
    <SpaceBackground variant="home">
      <View style={styles.container}>
        <SpaceTitleLogo />
        <Text style={styles.subtitle}>SPACE MATCH-3 ADVENTURE</Text>

        <View style={styles.barTrack}>
          <Animated.View style={[styles.barFillWrap, barStyle]}>
            <LinearGradient
              colors={['#45EAFF', '#FFD84A', '#FF7828']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.barFill}
            />
          </Animated.View>
        </View>
        <Text style={styles.loadingText}>Preparing warp engines...</Text>
      </View>
    </SpaceBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  subtitle: {
    marginTop: 12,
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 2.8,
  },
  barTrack: {
    marginTop: 40,
    width: 230,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(18, 26, 42, 0.88)',
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    overflow: 'hidden',
  },
  barFillWrap: {
    height: '100%',
    borderRadius: 99,
    overflow: 'hidden',
  },
  barFill: {
    flex: 1,
    borderRadius: 99,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
});
