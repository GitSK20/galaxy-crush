import React from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../types/game';
import { SpaceBackground } from '../../components/SpaceBackground/SpaceBackground';
import { LevelCard } from '../../components/LevelCard/LevelCard';
import { SpaceIcon } from '../../components/ui/SpaceIcon';
import { CELESTIAL_SPRITES } from '../../data/celestialAssets';
import { GALAXIES } from '../../data/galaxies';
import { getLevelById, LEVELS } from '../../data/levels';
import { useProgress } from '../../hooks/useProgress';
import { audioService } from '../../services/audioService';
import { COLORS, RADII } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'GalaxyMap'>;

const GALAXY_SPRITE = (id: string) => {
  switch (id) {
    case 'solar':
      return CELESTIAL_SPRITES.coronal_mass_ejection;
    case 'pulsar_field':
      return CELESTIAL_SPRITES.pulsar;
    case 'ice':
      return CELESTIAL_SPRITES.comet_nucleus;
    case 'volcano':
      return CELESTIAL_SPRITES.planetary_nebula;
    case 'alien':
      return CELESTIAL_SPRITES.magnetar;
    case 'dark':
      return CELESTIAL_SPRITES.black_hole;
    case 'crystal':
      return CELESTIAL_SPRITES.supernova_remnant;
    default:
      return CELESTIAL_SPRITES.spiral_galaxy;
  }
};

export function GalaxyMapScreen({ navigation }: Props) {
  const { progress, totalStars } = useProgress();

  const handleOpenLevel = (levelId: number) => {
    audioService.play('button');
    if (progress.lives <= 0) {
      Alert.alert('Out of Lives', 'Wait a bit for lives to regenerate!');
      return;
    }
    navigation.navigate('Game', { levelId });
  };

  return (
    <SpaceBackground variant="map">
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable
            style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.72 }]}
            onPress={() => navigation.goBack()}
          >
            <SpaceIcon name="back" size={20} />
          </Pressable>
          <View style={{ alignItems: 'center' }}>
            <Text style={styles.title}>Galaxy Map</Text>
            <Text style={styles.starsBadge}>★ {totalStars} / 60 Stars</Text>
          </View>
          <View style={styles.coinPill}>
            <SpaceIcon name="coin" size={14} />
            <Text style={styles.coinText}>{progress.coins}</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {/* Sector Carousel with Real Astrophotography */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.galaxyRow}>
            {GALAXIES.map((g) => (
              <View
                key={g.id}
                style={[styles.galaxyChip, g.implemented && { borderColor: g.accentColor }]}
              >
                <Image source={GALAXY_SPRITE(g.id)} style={styles.galaxyImg} resizeMode="contain" />
                <Text style={styles.galaxyName}>{g.name}</Text>
                <Text style={[styles.galaxyStatus, g.implemented && { color: COLORS.cyan }]}>
                  {g.implemented
                    ? g.levelRange[0] === g.levelRange[1]
                      ? `LVL ${g.levelRange[0]}`
                      : `${g.levelRange[1] - g.levelRange[0] + 1} LVLS`
                    : `LVL ${g.levelRange[0]}-${g.levelRange[1]}`}
                </Text>
                {!g.implemented && (
                  <View style={styles.chipLock}>
                    <SpaceIcon name="lock" size={11} />
                  </View>
                )}
              </View>
            ))}
          </ScrollView>

          <Text style={styles.sectionTitle}>FEATURED SECTOR • PULSAR FIELD</Text>
          <View style={{ marginBottom: 18 }}>
            <LevelCard
              level={getLevelById(34)}
              unlocked
              isCurrent
              stars={progress.completedLevels[34]?.stars ?? 0}
              onPress={() => handleOpenLevel(34)}
            />
          </View>

          <Text style={styles.sectionTitle}>SOLAR GALAXY EXPEDITION</Text>

          <View style={styles.pathList}>
            {LEVELS.filter((l) => l.galaxyId === 'solar').map((lvl, idx, arr) => {
              const unlocked = lvl.id <= progress.unlockedLevel;
              const isCurrent = lvl.id === progress.unlockedLevel;
              const stars = progress.completedLevels[lvl.id]?.stars ?? 0;
              return (
                <View key={lvl.id}>
                  <LevelCard
                    level={lvl}
                    unlocked={unlocked}
                    isCurrent={isCurrent}
                    stars={stars}
                    onPress={() => handleOpenLevel(lvl.id)}
                  />
                  {idx < arr.length - 1 && (
                    <View
                      style={[
                        styles.connector,
                        lvl.id < progress.unlockedLevel && styles.connectorLit,
                      ]}
                    />
                  )}
                </View>
              );
            })}
          </View>

          <Text style={styles.sectionTitle}>LOCKED DEEP-SPACE SECTORS</Text>
          <View style={styles.upcomingGrid}>
            {GALAXIES.filter((g) => !g.implemented).map((g) => (
              <View key={g.id} style={styles.upcomingCard}>
                <Image source={GALAXY_SPRITE(g.id)} style={styles.upcomingImg} resizeMode="contain" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.upcomingName}>{g.name}</Text>
                  <Text style={styles.upcomingTag}>{g.tagline}</Text>
                </View>
                <SpaceIcon name="lock" size={16} />
              </View>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
    </SpaceBackground>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    paddingTop: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.panelBgLight,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: '#F4F8FF',
    letterSpacing: 1.6,
  },
  starsBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.gold,
    marginTop: 1,
  },
  coinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.panelBg,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
  },
  coinText: {
    color: '#FFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  scroll: {
    paddingHorizontal: 14,
    paddingBottom: 34,
  },
  galaxyRow: {
    gap: 8,
    paddingVertical: 6,
    marginBottom: 14,
  },
  galaxyChip: {
    width: 112,
    padding: 10,
    borderRadius: RADII.md,
    backgroundColor: COLORS.panelBg,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    gap: 4,
    position: 'relative',
  },
  galaxyImg: {
    width: 44,
    height: 44,
  },
  galaxyName: {
    color: '#F1F6FC',
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  galaxyStatus: {
    color: COLORS.textMuted,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  chipLock: {
    position: 'absolute',
    top: 6,
    right: 6,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textSecondary,
    letterSpacing: 1.4,
    marginTop: 10,
    marginBottom: 8,
  },
  pathList: {
    marginBottom: 20,
  },
  connector: {
    width: 2,
    height: 12,
    marginLeft: 36,
    backgroundColor: 'rgba(148, 174, 206, 0.28)',
  },
  connectorLit: {
    backgroundColor: COLORS.cyan,
  },
  upcomingGrid: {
    gap: 8,
  },
  upcomingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: RADII.md,
    backgroundColor: 'rgba(10, 16, 28, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(130, 166, 206, 0.2)',
    opacity: 0.78,
  },
  upcomingImg: {
    width: 38,
    height: 38,
  },
  upcomingName: {
    color: '#E8F0FA',
    fontSize: 13.5,
    fontWeight: '800',
  },
  upcomingTag: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
});
